const express = require('express');
const fs = require('fs');
const path = require('path');
// API Key などの環境変数は .env.local から読み込む
require('dotenv').config({ path: '.env.local' });

const app = express();
const PORT = process.env.PORT || 8080;

app.use(express.json());
app.use(express.static('public'));

// ===== 設定 =====
// 利用するLLMプロバイダを選択します（'openai' または 'gemini'）
const PROVIDER = 'openai';

// プロバイダごとに利用するモデル
const MODELS = {
    openai: 'gpt-6-luna',        // OpenAI（デフォルト）
    gemini: 'gemini-4-hydrogen', // Google Gemini
};
const MODEL = MODELS[PROVIDER];

let promptTemplate;
try {
    promptTemplate = fs.readFileSync('prompt.md', 'utf8');
} catch (error) {
    console.error('Error reading prompt.md:', error);
    process.exit(1);
}

let dreamAnalysisPrompt;
try {
    dreamAnalysisPrompt = fs.readFileSync(path.join(__dirname, 'prompts', 'dream-analysis.md'), 'utf8');
} catch (error) {
    console.error('Error reading prompts/dream-analysis.md:', error);
    process.exit(1);
}

const OPENAI_API_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const OPENAI_RESPONSES_ENDPOINT = 'https://api.openai.com/v1/responses';
const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';
const OPENAI_IMAGE_ENDPOINT = 'https://api.openai.com/v1/images/generations';

const DREAM_ANALYSIS_SCHEMA = {
    type: 'object',
    additionalProperties: false,
    properties: {
        objects: {
            type: 'array',
            items: { type: 'string' },
            description: '夢に登場する主な物や生き物',
        },
        people: {
            type: 'array',
            items: { type: 'string' },
            description: '夢に登場する人物や存在',
        },
        places: {
            type: 'array',
            items: { type: 'string' },
            description: '夢に登場する場所や風景',
        },
        atmosphere: {
            type: 'string',
            description: '夢の雰囲気や感情を表す短い説明',
        },
        colors: {
            type: 'array',
            items: { type: 'string' },
            description: '夢に合う色の候補。夢に色の記述があれば優先する',
        },
        visualDetails: {
            type: 'string',
            description: '光、天候、時間帯、構図など、絵にするときの視覚的な手がかり',
        },
        summary: {
            type: 'string',
            description: '夢の内容を絵にする視点でまとめた短い日本語の説明',
        },
        imagePrompt: {
            type: 'string',
            description: '夢の場面を一枚の絵にするための簡潔な英語の指示文',
        },
    },
    required: ['objects', 'people', 'places', 'atmosphere', 'colors', 'visualDetails', 'summary', 'imagePrompt'],
};

// 夢の文章を分析し、後続の画像生成で使える構造化データを返す。
app.post('/api/dream/analyze', async (req, res) => {
    const dreamText = typeof req.body?.dreamText === 'string' ? req.body.dreamText.trim() : '';

    if (!dreamText || dreamText.length > 2000) {
        return res.status(400).json({ error: '夢の内容は1〜2,000文字で入力してください。' });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        return res.status(503).json({ error: '夢の分析を利用できません。サーバーにOPENAI_API_KEYを設定してください。' });
    }

    try {
        const response = await fetch(OPENAI_RESPONSES_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: process.env.OPENAI_ANALYSIS_MODEL || MODELS.openai,
                instructions: dreamAnalysisPrompt,
                input: '夢の文章を分析してください。\n\n' + dreamText,
                max_output_tokens: 1200,
                text: {
                    format: {
                        type: 'json_schema',
                        name: 'dream_analysis',
                        strict: true,
                        schema: DREAM_ANALYSIS_SCHEMA,
                    },
                },
            }),
        });

        const payload = await response.json();
        if (!response.ok) {
            console.error('Dream analysis API error:', payload.error?.message || response.statusText);
            return res.status(502).json({ error: '夢を分析できませんでした。少し時間をおいて、もう一度お試しください。' });
        }

        const responseText = extractResponsesOutputText(payload);
        if (!responseText) {
            console.error('Dream analysis API returned no text. Status:', payload.status || 'unknown');
            return res.status(502).json({ error: '分析結果を受け取れませんでした。もう一度お試しください。' });
        }

        const analysis = JSON.parse(responseText);
        if (!isDreamAnalysis(analysis)) {
            console.error('Dream analysis API returned an unexpected result shape.');
            return res.status(502).json({ error: '分析結果を読み取れませんでした。もう一度お試しください。' });
        }

        res.set('Cache-Control', 'no-store');
        return res.json({ analysis });
    } catch (error) {
        console.error('Dream analysis error:', error.message || error);
        return res.status(502).json({ error: '夢の分析に接続できませんでした。時間をおいて、もう一度お試しください。' });
    }
});

// 夢の文章からイメージ画像を生成する。APIキーはサーバー内に保持する。
app.post('/api/dream-image', async (req, res) => {
    const dreamText = typeof req.body?.dreamText === 'string' ? req.body.dreamText.trim() : '';
    const styles = {
        storybook: 'a softly painted picture-book illustration, gentle colors and delicate texture',
        cinematic: 'a surreal cinematic still, atmospheric lighting and subtle film grain',
        watercolor: 'an ethereal watercolor painting, flowing pigments and soft edges',
        collage: 'a poetic mixed-media collage, layered paper textures and unexpected scale',
    };
    const style = styles[req.body?.style];

    if (!dreamText || dreamText.length > 2000) {
        return res.status(400).json({ error: '夢の内容は1〜2,000文字で入力してください。' });
    }
    if (!style) {
        return res.status(400).json({ error: '絵のタッチを選び直してください。' });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        return res.status(503).json({ error: '画像生成の準備ができていません。OPENAI_API_KEYを設定してください。' });
    }

    const prompt = [
        'Create one beautiful, evocative illustration of a dream scene.',
        'Preserve the concrete objects, people, places, and emotional atmosphere described below.',
        'Let the scene feel dreamlike and slightly surreal while remaining visually coherent.',
        'Do not add captions, lettering, borders, or a collage of multiple unrelated scenes.',
        `Art direction: ${style}.`,
        `Dream description: ${dreamText}`,
    ].join('\n');

    try {
        const response = await fetch(OPENAI_IMAGE_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2',
                prompt,
                size: '1024x1024',
                quality: 'medium',
                output_format: 'jpeg',
                n: 1,
            }),
        });

        const payload = await response.json();
        if (!response.ok) {
            console.error('Image API Error:', payload.error?.message || response.statusText);
            return res.status(502).json({ error: '画像を作れませんでした。少し時間をおいて、もう一度お試しください。' });
        }

        const image = payload.data?.[0]?.b64_json;
        if (typeof image !== 'string' || !image) {
            throw new Error('Image API returned no image data');
        }

        res.set('Cache-Control', 'no-store');
        res.json({ image: `data:image/jpeg;base64,${image}` });
    } catch (error) {
        console.error('Dream image generation error:', error);
        res.status(502).json({ error: '画像生成に接続できませんでした。時間をおいて、もう一度お試しください。' });
    }
});

// public/ 内のアプリページ一覧を返す
app.get('/api/pages', (req, res) => {
    const files = fs.readdirSync('public')
        .filter(name => name.endsWith('.html') && name !== 'index.html');
    res.json(files);
});

// 問題数の上限（過剰なリクエストでトークンを浪費しないようにする）
const MAX_COUNT = 20;

app.post('/api/', async (req, res) => {
    try {
        // title と、変数置換に使うその他のキーを受け取る
        // （prompt.md がプロンプトを定義するので、リクエストでの上書きは許可しない）
        const { title = 'Generated Content', ...variables } = req.body;

        // count が指定されている場合は 1〜MAX_COUNT の範囲に収める
        if (variables.count !== undefined) {
            const count = Number(variables.count);
            if (!Number.isInteger(count) || count < 1 || count > MAX_COUNT) {
                return res.status(400).json({
                    error: `count must be an integer between 1 and ${MAX_COUNT}`,
                });
            }
        }

        // prompt.md のテンプレート変数 ${key} をリクエストの値で置換する
        const finalPrompt = fillTemplate(promptTemplate, variables);

        let result;
        if (PROVIDER === 'openai') {
            result = await callOpenAI(finalPrompt);
        } else if (PROVIDER === 'gemini') {
            result = await callGemini(finalPrompt);
        } else {
            return res.status(400).json({ error: 'Invalid provider configuration' });
        }

        res.json({
            title: title,
            data: result,
        });

    } catch (error) {
        // 詳細はサーバーログにのみ出力し、クライアントには汎用メッセージを返す
        console.error('API Error:', error);
        res.status(500).json({ error: 'Failed to generate content. Please try again.' });
    }
});

// prompt.md 内の ${key} を variables の値で安全に置換する
function fillTemplate(template, variables) {
    return template.replace(/\$\{(\w+)\}/g, (match, key) => {
        return Object.prototype.hasOwnProperty.call(variables, key)
            ? String(variables[key])
            : match; // 対応する値がなければそのまま残す
    });
}

// Responses API の出力から、構造化されたJSONテキストを取り出す。
function extractResponsesOutputText(payload) {
    if (typeof payload.output_text === 'string' && payload.output_text) {
        return payload.output_text;
    }

    for (const item of payload.output || []) {
        if (item.type !== 'message' || !Array.isArray(item.content)) continue;
        const textPart = item.content.find(part => part.type === 'output_text' && typeof part.text === 'string');
        if (textPart) return textPart.text;
    }

    return '';
}

// OpenAIの構造化出力に加え、API結果をアプリへ返す前にも型を確認する。
function isDreamAnalysis(value) {
    const isStringArray = (items) => Array.isArray(items) && items.every(item => typeof item === 'string');
    return value !== null
        && typeof value === 'object'
        && isStringArray(value.objects)
        && isStringArray(value.people)
        && isStringArray(value.places)
        && typeof value.atmosphere === 'string'
        && isStringArray(value.colors)
        && typeof value.visualDetails === 'string'
        && typeof value.summary === 'string'
        && typeof value.imagePrompt === 'string';
}

async function callOpenAI(prompt) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
        throw new Error('OPENAI_API_KEY environment variable is not set');
    }

    const response = await fetch(OPENAI_API_ENDPOINT, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: MODEL,
            messages: [
                { role: 'system', content: prompt }
            ],
            max_completion_tokens: 2000,
            response_format: { type: "json_object" }
        })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'OpenAI API error');
    }

    const data = await response.json();
    const responseText = data.choices[0].message.content;
    return extractArray(responseText);
}

async function callGemini(prompt) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error('GEMINI_API_KEY environment variable is not set');
    }

    const response = await fetch(`${GEMINI_API_BASE_URL}${MODEL}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            contents: [{
                parts: [{ text: prompt }]
            }],
            generationConfig: {
                // 思考型モデルでは思考トークンもこの上限に含まれるため、余裕を持たせる
                maxOutputTokens: 8192,
                response_mime_type: "application/json",
                // クイズ生成に深い思考は不要。HIGH（既定）だと思考で上限に達し JSON が途中で切れることがある
                thinkingConfig: { thinkingLevel: "LOW" }
            }
        })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'Gemini API error');
    }

    const data = await response.json();
    const responseText = data.candidates[0].content.parts[0].text;
    return extractArray(responseText);
}

// LLM が返した JSON 文字列をパースし、最初に見つかった配列を取り出す
function extractArray(responseText) {
    let parsedData;
    try {
        parsedData = JSON.parse(responseText);
    } catch (parseError) {
        throw new Error('Failed to parse LLM response: ' + parseError.message);
    }

    const arrayData = Object.values(parsedData).find(Array.isArray);
    if (!arrayData) {
        throw new Error('No array found in the LLM response object.');
    }
    return arrayData;
}

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`Config: ${PROVIDER} - ${MODEL}`);
});
