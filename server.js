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

function escapeSvgText(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
    })[character]);
}

function hasDreamWord(text, words) {
    return words.some(word => text.includes(word));
}

function dreamPalette(colors) {
    const palettes = [
        { words: ['青', '蒼', '藍', '水色', 'blue', 'navy', 'cyan', 'teal', 'turquoise'], sky: '#c5e0e7', far: '#8db8c3', ground: '#9fbea9', accent: '#527c91', light: '#fff0c8' },
        { words: ['桃', 'ピンク', 'pink', 'rose'], sky: '#f3d9dd', far: '#d8aebd', ground: '#b6c4a4', accent: '#ad718b', light: '#fff0cd' },
        { words: ['紫', 'すみれ', '藤', 'purple', 'violet', 'lilac', 'lavender'], sky: '#dfd8e9', far: '#b0a5c8', ground: '#aebcaa', accent: '#776a9c', light: '#fff0c8' },
        { words: ['黄', '金', 'gold', 'yellow', 'amber'], sky: '#f4e4c6', far: '#dfbd8d', ground: '#afbd8e', accent: '#ae7d49', light: '#fff5d5' },
        { words: ['緑', '翠', 'green', 'emerald'], sky: '#d5e7d7', far: '#9fbea4', ground: '#89aa8d', accent: '#527c64', light: '#fff1ce' },
        { words: ['橙', 'オレンジ', 'orange', 'coral'], sky: '#f1ded0', far: '#dcae91', ground: '#a9ba9a', accent: '#b8755d', light: '#fff0cf' },
        { words: ['赤', '紅', 'red', 'crimson'], sky: '#efd9d5', far: '#d0a19c', ground: '#aeba99', accent: '#a76268', light: '#fff0cf' },
        { words: ['白', '銀', 'silver', 'white'], sky: '#e2e6e8', far: '#b5c3ca', ground: '#acbba9', accent: '#6d8291', light: '#fff8e4' },
    ];
    const selected = [...new Set(colors
        .map(color => palettes.find(candidate => hasDreamWord(String(color).toLowerCase(), candidate.words)))
        .filter(Boolean))];
    const [primary = palettes[2], secondary, tertiary] = selected;
    return {
        ...primary,
        far: secondary?.far || primary.far,
        accent: secondary?.accent || primary.accent,
        ground: tertiary?.ground || secondary?.ground || primary.ground,
    };
}

function dreamSeed(value) {
    let hash = 2166136261;
    for (const character of value) {
        hash ^= character.codePointAt(0);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function drawTree(x, y, size, fill, outline) {
    return `<g transform="translate(${x} ${y}) scale(${size / 100})" stroke="${outline}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M-5 0q7-24 2-46M-2-27q-14-13-20-12M-2-36q13-12 18-17" fill="none" stroke-width="7"/><path d="M0-98q-6 17-29 28 16 2 26-2-24 19-35 38 22-6 38-18-12 21-16 39Q2-21 8-42q8 20 26 29-4-23-19-40 15 8 34 8-17-20-37-28Q29-79 28-91q-12 9-25 10Z" fill="${fill}"/><path d="M-10-67q8-11 20-12M-21-43q12-7 24-9" fill="none" stroke="#fff5dd" stroke-opacity=".55" stroke-width="2"/></g>`;
}

function classifyDreamSubject(text) {
    const kinds = [
        ['cat', ['猫', 'ねこ', 'ネコ', 'cat', 'kitten']],
        ['dog', ['犬', 'いぬ', 'イヌ', 'dog', 'puppy']],
        ['fox', ['狐', 'きつね', 'fox']],
        ['bear', ['熊', 'くま', 'bear']],
        ['horse', ['馬', 'うま', 'horse', 'pony']],
        ['rabbit', ['うさぎ', '兎', 'rabbit', 'bunny']],
        ['bird', ['鳥', 'とり', 'bird', 'owl', 'ふくろう', '鷲', '白鳥']],
        ['fish', ['魚', 'さかな', 'fish', '鯨', 'くじら', 'whale', 'イルカ', 'dolphin']],
        ['train', ['電車', '列車', '汽車', 'train', 'バス', 'bus']],
        ['boat', ['船', '舟', 'boat', 'ship', 'ヨット']],
        ['car', ['車', '自動車', 'car', 'auto', 'タクシー']],
        ['plane', ['飛行機', '航空機', 'plane', 'airplane']],
        ['rocket', ['ロケット', 'rocket']],
        ['balloon', ['風船', '気球', 'balloon']],
        ['rainbow', ['虹', 'rainbow']],
        ['fire', ['火', '炎', '焚き火', 'fire', 'flame', 'bonfire']],
        ['flower', ['花火', '花', 'flower', '桜', 'さくら', 'バラ', '薔薇']],
        ['umbrella', ['傘', 'umbrella']],
        ['book', ['本', 'book', '絵本', '手紙', 'letter']],
        ['key', ['鍵', 'かぎ', 'key']],
        ['door', ['扉', 'ドア', 'door', '入口', '門']],
        ['clock', ['時計', 'clock', '時間']],
        ['mirror', ['鏡', 'mirror']],
        ['person', ['人', '友だち', '友達', '母', '父', '家族', '子ども', '少女', '少年', '女性', '男性', 'person', 'child', 'girl', 'boy', 'friend', 'mother', 'father']],
        ['mountain', ['山', 'mountain', '火山']],
        ['castle', ['城', 'castle', '宮殿', 'palace']],
        ['bridge', ['橋', 'bridge']],
        ['cloud', ['雲', 'cloud']],
        ['star', ['星', 'star', '惑星', 'planet']],
        ['moon', ['月', 'moon']],
        ['sun', ['太陽', 'sun']],
    ];
    return kinds.find(([, words]) => hasDreamWord(text, words))?.[0] || 'dream';
}

function drawDreamSubject(kind, x, y, palette, scale = 1) {
    const outline = '#66596f';
    const body = palette.accent;
    const cream = '#fff2d7';
    const eye = '#40394b';
    const drawings = {
        cat: `<path d="M-71-12-65-77-17-47h34l48-30 6 66q8 68-54 75-61-5-61-76Z" fill="#dcae85"/><path d="m-65-63 33 20m64-20L-1-43" fill="none" stroke="#f4d8b5" stroke-width="8"/><ellipse cx="-24" cy="-1" rx="5" ry="8" fill="${eye}" stroke="none"/><ellipse cx="24" cy="-1" rx="5" ry="8" fill="${eye}" stroke="none"/><path d="m-7 17 7 6 7-6m-7 6q-8 13-18 7m18-7q8 13 18 7M-39 22l-37-7m37 17-35 7m113-17 37-7m-37 17 35 7" fill="none" stroke-width="3"/>`,
        dog: `<path d="M-67-43q-24-46-48-19-4 38 34 53-8 56 49 69 59-5 57-67 40-20 34-55-24-27-48 17Z" fill="#d6ad7e"/><path d="M-90-47q4 20 20 27m80-27q-4 20-20 27" fill="none" stroke="#f1d5aa" stroke-width="10"/><ellipse cy="20" rx="22" ry="17" fill="${cream}" stroke="none"/><circle cy="11" r="6" fill="${eye}" stroke="none"/><circle cx="-23" cy="-8" r="5" fill="${eye}" stroke="none"/><circle cx="23" cy="-8" r="5" fill="${eye}" stroke="none"/><path d="M-10 38q10 9 20 0" fill="none"/>`,
        fox: `<path d="m-74-22-4-70 58 35q21-8 42 0l57-35-4 70q31 79-24 109-52 29-102 0-55-30-23-109Z" fill="#d88c68"/><path d="m-70-76 37 27m70 0 37-27" fill="none" stroke="#f4d7ae" stroke-width="10"/><path d="M-49 22q49-53 98 0-9 56-49 59-40-3-49-59Z" fill="#fff0d6" stroke="none"/><circle cx="-24" cy="-5" r="5" fill="${eye}" stroke="none"/><circle cx="24" cy="-5" r="5" fill="${eye}" stroke="none"/><path d="M-9 26q9-5 18 0l-9 9Z" fill="#504453" stroke="none"/><path d="M-9 39q9 10 18 0" fill="none"/>`,
        bear: `<path d="M-68-31q-17-29 5-49 24-18 45 6 18-8 36 0 21-24 45-6 22 20 5 49 24 72-18 113-48 46-100 0-42-41-18-113Z" fill="#b98b70"/><circle cx="-51" cy="-60" r="20" fill="#b98b70"/><circle cx="51" cy="-60" r="20" fill="#b98b70"/><ellipse cy="17" rx="37" ry="31" fill="#ead2ae" stroke="none"/><circle cx="-23" cy="-8" r="5" fill="${eye}" stroke="none"/><circle cx="23" cy="-8" r="5" fill="${eye}" stroke="none"/><ellipse cy="9" rx="8" ry="6" fill="#554551" stroke="none"/><path d="M-11 26q11 10 22 0" fill="none"/>`,
        horse: `<path d="M-67-53q8-43 48-42 39 1 54 33 47 16 41 71l-24 34q-31-19-57-6-45 15-74-13-33-32 12-77Z" fill="#ad7c66"/><path d="M-51-87q-14-40 5-56 32 13 34 57m38 1q-3-41 23-51 20 24 3 60" fill="#ad7c66"/><path d="M-52-22q29-14 57 4m-54 17q25-12 50 2" fill="none" stroke="#e4c6a4" stroke-width="8"/><circle cx="30" cy="-26" r="5" fill="${eye}" stroke="none"/><path d="M-63-6q-40 19-27 53 12 20 27 4m91-3q30 22 47 0" fill="none" stroke="#6b5864" stroke-width="5"/>`,
        rabbit: `<ellipse cx="-28" cy="-67" rx="18" ry="57" transform="rotate(-12 -28 -67)" fill="#f1dcd1"/><ellipse cx="29" cy="-67" rx="18" ry="57" transform="rotate(12 29 -67)" fill="#f1dcd1"/><path d="M-66 0q0-62 66-62T66 0q0 61-66 65Q-66 61-66 0Z" fill="${cream}"/><path d="M-39-42q11-11 22-4m34 4q-11-11-22-4" fill="none" stroke="#e9b7b5" stroke-width="6"/><circle cx="-22" cy="-4" r="5" fill="${eye}" stroke="none"/><circle cx="22" cy="-4" r="5" fill="${eye}" stroke="none"/><circle cy="16" r="6" fill="#d88f98" stroke="none"/><path d="M-11 27q11 10 22 0" fill="none"/>`,
        bird: `<path d="M-82 10q-15-53 17-78 35 7 61 49 23-46 68-54 32 28 7 66 13 43-27 70-66 36-119-9Z" fill="#e2b67d"/><path d="M-49 15q26-47 62-37Q3 15-22 40Z" fill="#f4d9aa"/><circle cx="35" cy="-31" r="6" fill="${eye}" stroke="none"/><path d="m66-17 38 11-35 14" fill="#d18d65"/><path d="M-9 62v20m25-20v20" fill="none" stroke="#9b765f" stroke-width="4"/>`,
        fish: `<path d="M-99 0q46-69 112-39 20 9 43-18l48-39v192l-48-39q-23-27-43-18Q-53 69-99 0Z" fill="#83b8c0"/><path d="M-42-28q32 27 0 56" fill="none" stroke="#d5ece0" stroke-width="8"/><circle cx="-55" cy="-8" r="6" fill="${eye}" stroke="none"/><path d="M-5-38q18 38 0 76" fill="none" stroke="#527e91" stroke-width="3"/>`,
        train: `<path d="M-94-65h151q36 0 42 38l13 80h-218v-84q0-34 12-34Z" fill="#e8ad83"/><path d="M-77-43h49v39h-49Zm67 0h50v39h-50Zm68 0h35v39h-35Z" fill="#88b8c1"/><path d="M-93 28h204" stroke="${cream}" stroke-width="9"/><circle cx="-54" cy="59" r="14" fill="#5b5666"/><circle cx="64" cy="59" r="14" fill="#5b5666"/><path d="M-104 77h223m-210 8 17-12m41 12 17-12m41 12 17-12m41 12 17-12" fill="none" stroke="#80738a" stroke-width="4"/>`,
        boat: `<path d="M-124 16h248l-34 48H-85Z" fill="#b87968"/><path d="M-5 12v-116L81 12Z" fill="#fff1d2"/><path d="M-18 9v-85l-68 85Z" fill="#df9e9e"/><path d="M-124 69q31-15 62 0t62 0 62 0 62 0" fill="none" stroke="#79aeba" stroke-width="7"/>`,
        car: `<path d="m-104 20 16-49q9-27 36-27h74q31 0 43 27l27 49v35h-196Z" fill="#e28f79"/><path d="m-72-35 13-27h66l19 27Z" fill="#a8d0d4"/><path d="M-99 10h189" fill="none" stroke="#f8d6a1" stroke-width="7"/><circle cx="-58" cy="60" r="17" fill="#fff0c5"/><circle cx="58" cy="60" r="17" fill="#fff0c5"/>`,
        plane: `<path d="M-119 13 119-18q13-2 11 11L34 29l-11 72q-2 10-11 5L-19 35l-69 31q-10 4-12-7l-4-23-31-8q-12-4-1-15Z" fill="#d7e4da"/><path d="M-38 26 13-54q7-10 15 0L7 22m-82 28 11 34q2 9 10 5l27-16" fill="#f4d39c"/><path d="m-82 10 153-20" fill="none" stroke="#fff9e9" stroke-width="5"/>`,
        rocket: `<path d="M0-112q63 22 58 92l-20 49h-76l-20-49q-5-70 58-92Z" fill="#e9b17d"/><path d="M-38 25q-40 4-43 42l43-15m76-27q40 4 43 42L38 52" fill="#d18f88"/><circle cy="-36" r="23" fill="#a5ccd0" stroke="#fff2d7" stroke-width="7"/><path d="m-22 30 22 68 22-68Z" fill="#f5d78e" stroke="none"/><path d="M-12 51 0 83l12-32" fill="#e29470" stroke="none"/>`,
        balloon: `<path d="M0-114q86 0 74 94-8 55-74 85-66-30-74-85-12-94 74-94Z" fill="#e89aa3"/><path d="m-13 65 13 20 13-20m-13 20v51q0 22 21 22" fill="none" stroke-linecap="round"/><path d="M-40-69q-18 34-5 60" fill="none" stroke="#fff6df" stroke-width="9" stroke-linecap="round"/>`,
        rainbow: `<path d="M-109 83q0-111 109-111t109 111M-84 83q0-85 84-85t84 85M-58 83q0-59 58-59t58 59" fill="none" stroke="#d98f85" stroke-width="17"/><path d="M-84 83q0-85 84-85t84 85" fill="none" stroke="#e9c47e" stroke-width="13"/><path d="M-58 83q0-59 58-59t58 59" fill="none" stroke="#8eb4a0" stroke-width="11"/>`,
        fire: `<path d="M-4 75q-62-31-21-95 6 29 23 35 8-53 53-96-13 50 21 75 40 45 9 81-30 35-85 34Z" fill="#df8b69"/><path d="M0 72q-30-19-11-51 6 16 17 20 3-29 24-49-4 29 15 44 15 28-7 39-18 10-38-3Z" fill="#f4d18a" stroke="none"/><path d="M-93 86h186M-68 59-42 86m110-27L42 86" fill="none" stroke="#8e6c68" stroke-width="12" stroke-linecap="round"/>`,
        flower: `<path d="M0 23v116m0-48q-41-44-69-18 18 41 69 39m0 11q39-42 69-17-17 40-69 39" fill="#83a986"/><path d="M0-43q12 25 39 20-4 27 22 37-21 18-9 43-29-5-52 15-23-20-52-15 12-25-9-43 26-10 22-37Q-12-18 0-43Z" fill="#eaa9b5"/><circle cy="16" r="16" fill="#f3d68f"/><path d="M-35-3q14-9 23-2m42 0q-10-7-23 2" fill="none" stroke="#fff0dc" stroke-width="3"/>`,
        umbrella: `<path d="M-111-10q9-85 111-94 102 9 111 94-28-25-55 0-28-25-56 0-28-25-56 0-27-25-55 0Z" fill="#b79bc8"/><path d="M0-10v95q0 27 22 27t22-27" fill="none" stroke-linecap="round"/><path d="M-50-36q48-34 100 0" fill="none" stroke="#e8d6ed" stroke-width="5"/>`,
        book: `<path d="M-102-58q55-14 102 20 47-34 102-20V62Q45 48 0 82q-45-34-102-20Z" fill="#e8bf82"/><path d="M0-38v120m-78-77q26-4 51 10m-51 17q26-4 51 10m105-37q-26-4-51 10m51 17q-26-4-51 10" fill="none" stroke="#fff1d1" stroke-width="4"/><path d="M-90-45q46-9 79 14m22 0q33-23 79-14" fill="none" stroke="#ae765f" stroke-width="3"/>`,
        key: `<circle cx="-42" cy="-22" r="44" fill="none" stroke="#d4a45d" stroke-width="17"/><path d="M-8 10 91 109m-41-41 23-23m-4 45 24-24" fill="none" stroke="#d4a45d" stroke-width="17" stroke-linecap="round"/>`,
        door: `<path d="M-70 82V-78q70-35 140 0V82Z" fill="#ba826c"/><path d="M-52 66V-64q52-23 104 0V66Z" fill="#e7bd91"/><circle cx="36" cy="7" r="6" fill="#f6dc9c" stroke="none"/><path d="M-92 83h184m-150-164q58-25 116 0" fill="none" stroke="#fff0cf" stroke-width="4"/>`,
        clock: `<circle r="83" fill="#f5e3bd"/><circle r="70" fill="#fff7e4" stroke="#b98768" stroke-width="5"/><path d="M0-49v52l34 23" fill="none" stroke="#66596f" stroke-width="8" stroke-linecap="round"/><circle r="7" fill="#b87968" stroke="none"/>`,
        mirror: `<path d="M0-108q75 0 75 83v22q0 82-75 82t-75-82v-22q0-83 75-83Z" fill="#bdcdd0"/><path d="M0-94q59 0 59 70v20q0 66-59 66t-59-66v-20q0-70 59-70Z" fill="#e5f1e9" stroke="#a77d71" stroke-width="6"/><path d="M-29-45q20-24 45-18M-44-7q14-14 30-12" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/>`,
        person: `<path d="M-47-4q-4-72 47-72t47 72q-4 45-47 47-43-2-47-47Z" fill="#e8c5a5"/><path d="M-57-26q-1-66 57-66t57 66q-22-26-50-26-23 24-64 26Z" fill="#6f5b65"/><circle cx="-18" cy="-8" r="4" fill="${eye}" stroke="none"/><circle cx="18" cy="-8" r="4" fill="${eye}" stroke="none"/><path d="M-10 12q10 8 20 0" fill="none"/><path d="M-91 122q7-64 91-64t91 64v27h-182Z" fill="${body}"/><path d="M-54 73q12 18 25 28m83-28Q42 91 29 101" fill="none" stroke="#fff3d9" stroke-width="7" stroke-linecap="round"/>`,
        mountain: `<path d="m-133 91 81-113 33 42L39-67 136 91Z" fill="#9a9eb5"/><path d="m-52-22 33-46 35 48-22-8-15 13-13-16Zm91-45 28 43-23-8-13 13-11-16Z" fill="#f5eee0" stroke="none"/><path d="m-130 94 91-42 52 17 51-36 76 60Z" fill="#80927d"/>`,
        castle: `<path d="M-103 79v-92h27v-50h38v50h76v-50h38v50h27v92Z" fill="#cfaa8b"/><path d="m-110-14 20-35 20 35m30 0 20-35 20 35m29 0 20-35 20 35m30 0 20-35 20 35" fill="#a97872"/><path d="M-17 79V32q17-32 34 0v47" fill="#795d73"/><path d="M-70 7h19v24h-19Zm101 0h19v24H31Z" fill="#fff0c7"/>`,
        star: `<path d="m0-104 25 69 73-24-44 64 57 50-75-4L0 124l-36-73-75 4 57-50-44-64 73 24Z" fill="#f4d177"/><circle cy="10" r="21" fill="#fff0ca" stroke="none"/><path d="M-13 15q13 13 26 0" fill="none" stroke-width="4"/>`,
        bridge: `<path d="M-132 64h264M-112 42q112-103 224 0M-82 36v28m41-55v55m41-68v68m41-55v55m41-28v28" fill="none" stroke="#b77e70" stroke-width="12" stroke-linecap="round"/><path d="M-118 5h236" fill="none" stroke="#f4d7aa" stroke-width="6"/><path d="M-123 83q55-18 110 0t110 0" fill="none" stroke="#88bac0" stroke-width="7"/>`,
        cloud: `<path d="M-110 39q-20-44 27-58 19-66 82-43 42-46 89 4 52-3 57 48 44 48-6 76h-226q-30-7-23-27Z" fill="#fff8e9"/><path d="M-59 30q20 9 40 0m35 0q20 9 40 0" fill="none" stroke="#b1a0aa" stroke-width="5" stroke-linecap="round"/><circle cx="-38" cy="-7" r="5" fill="#756a7b" stroke="none"/><circle cx="38" cy="-7" r="5" fill="#756a7b" stroke="none"/>`,
        moon: `<path d="M30-101q-28 36-9 82t76 52q-22 49-77 45-91-5-97-88-4-78 65-100 24-7 42 9Z" fill="#f4d891"/><circle cx="-1" cy="-17" r="5" fill="#c79b70" stroke="none"/><circle cx="38" cy="24" r="4" fill="#c79b70" stroke="none"/>`,
        sun: `<circle r="59" fill="#f5d488"/><g stroke="#e6b66f" stroke-width="7" stroke-linecap="round"><path d="M0-94v-20m0 228v-20M-94 0h-20m228 0h-20m-160-66-15-15m162 162-15-15m0-132 15-15M-81 81l15-15"/></g><circle cx="-20" cy="-5" r="5" fill="#765e6d" stroke="none"/><circle cx="20" cy="-5" r="5" fill="#765e6d" stroke="none"/><path d="M-17 19q17 16 34 0" fill="none"/>`,
        dream: `<path d="M0-99q77 0 77 77v22q0 77-77 77t-77-77v-22q0-77 77-77Z" fill="#c1b4cd"/><path d="M0-79q57 0 57 58v19q0 57-57 57t-57-57v-19q0-58 57-58Z" fill="#e9dfd8" stroke="#776b80" stroke-width="5"/><path d="M-29-28q12-13 24 0m10 0q12-13 24 0m-27 27q12 12 24 0" fill="none" stroke="#8a7686" stroke-width="4" stroke-linecap="round"/><path d="M-92-92q15-18 30 0m124 124q15-18 30 0" fill="none" stroke="#d4b577" stroke-width="5" stroke-linecap="round"/>`,
    };
    const yOffset = kind === 'balloon' ? -5 : kind === 'flower' ? 5 : 0;
    return `<g transform="translate(${x} ${y + yOffset}) scale(${scale})" stroke="${outline}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><ellipse cx="8" cy="145" rx="108" ry="19" fill="#66596f" opacity=".15" stroke="none"/><g>${drawings[kind] || drawings.dream}</g><path d="M-83-121q30-24 68-16" fill="none" stroke="#fff8e8" stroke-width="4" stroke-opacity=".8"/></g>`;
}

function createDreamSvg(analysis, style) {
    const objects = [...analysis.objects, ...analysis.people].slice(0, 8);
    const placeText = analysis.places.join(' ');
    const sceneText = [placeText, analysis.atmosphere, analysis.visualDetails, analysis.summary, analysis.imagePrompt].join(' ').toLowerCase();
    const objectText = objects.join(' ').toLowerCase();
    const palette = dreamPalette(analysis.colors);
    const seed = dreamSeed(`${analysis.summary}:${objectText}:${placeText}`);
    const night = hasDreamWord(sceneText, ['夜', 'よる', '真夜中', '月明かり', '星空', 'night', 'midnight', 'moonlight', 'starlit']);
    const rainy = hasDreamWord(sceneText, ['雨', '嵐', 'storm', 'rain', '雨音']);
    const snowy = hasDreamWord(sceneText, ['雪', '吹雪', 'snow', 'snowfall']);
    const seaside = hasDreamWord(sceneText, ['海', '浜辺', '波', '湖', '川', '水辺', 'ocean', 'sea', 'beach', 'wave', 'lake', 'river']);
    const forest = hasDreamWord(sceneText, ['森', '林', '山', '庭', '草原', 'forest', 'woods', 'mountain', 'garden', 'meadow']);
    const town = hasDreamWord(sceneText, ['街', '町', '建物', '家', '城', '駅', '学校', 'ビル', 'city', 'town', 'building', 'house', 'castle', 'station', 'school']);
    const indoors = hasDreamWord(sceneText, ['部屋', '室内', '家の中', '窓辺', '廊下', 'bedroom', 'indoors', 'inside', 'room', 'hallway']);
    const flying = hasDreamWord(sceneText, ['空を飛', '飛んで', '浮かぶ', '浮いて', '空中', 'flying', 'floating', 'soaring']);
    const depictedSubjects = objects.map(classifyDreamSubject).filter(kind => kind !== 'dream');
    const subject = depictedSubjects[0] || 'dream';
    const secondarySubject = depictedSubjects.find(kind => kind !== subject);
    const x = 438 + (seed % 85);
    const heroY = seaside ? (subject === 'fish' ? 570 : 525) : indoors ? 474 : flying ? 430 : 500;
    const deepSky = night ? '#45415f' : palette.sky;
    const horizon = seaside ? 508 : indoors ? 590 : 548;

    let land;
    if (seaside) {
        land = `<path d="M0 ${horizon}q112-62 226-4t231 0q115-66 243-1t260 4v452H0Z" fill="${palette.far}"/><path d="M0 586q111-36 223 0t225 0q110-37 225 0t287-4v374H0Z" fill="#83aeba"/><path d="M0 634q90-23 180 0t180 0q105-26 210 0t210 0q95-24 180 0M0 718q100-27 200 0t200 0q120-26 240 0t240 0M0 823q88-20 176 0t176 0q90-19 180 0t180 0t180 0" fill="none" stroke="#d9eee2" stroke-opacity=".75" stroke-width="5" stroke-linecap="round"/><path d="M0 835q179-65 344-3 113 42 236 1 177-59 380 6v121H0Z" fill="#dfc69f"/>`;
    } else if (indoors) {
        land = `<rect y="0" width="960" height="598" fill="#e8d9cf"/><path d="M0 598h960v362H0Z" fill="#bc9079"/><path d="M0 636q243 27 480 0t480 0M0 718q243 28 480 0t480 0M0 807q243 28 480 0t480 0M0 900q243 25 480 0t480 0" fill="none" stroke="#e7c8a6" stroke-opacity=".72" stroke-width="4"/><path d="M0 596q240 19 480 0t480 0" fill="none" stroke="#8a6e70" stroke-width="8"/>`;
    } else if (town) {
        land = `<path d="M0 ${horizon+38}q170-87 319-8t310-8q169-74 331 5v423H0Z" fill="${palette.far}"/><path d="M0 631q220-67 432 5t528-7v331H0Z" fill="${palette.ground}"/><path d="M385 960q34-137 88-253t89-98q26 11 63 351Z" fill="#d9c19f" opacity=".82"/><path d="M486 960q31-161 72-257m30 257q-5-145-30-257" fill="none" stroke="#fff0d1" stroke-width="5" stroke-opacity=".7"/>`;
    } else if (forest) {
        land = `<path d="M0 ${horizon+15}q132-101 264 4 131-111 260 0 155-101 436 0v412H0Z" fill="${palette.far}"/><path d="M0 630q193-92 378-2 192-82 582-2v334H0Z" fill="${palette.ground}"/><path d="M0 815q183-35 340 18t310-5q160-51 310 1v131H0Z" fill="#759478" opacity=".7"/>`;
    } else {
        land = `<path d="M0 ${horizon+15}q117-55 234 0t234 0q117-55 234 0t258 0v412H0Z" fill="${palette.far}"/><path d="M0 626q180-81 355 0t321 0q130-45 284 0v334H0Z" fill="${palette.ground}"/><path d="M0 838q165-47 315 5t327 0q166-48 318 0v117H0Z" fill="#77947c" opacity=".55"/>`;
    }

    const stars = night
        ? Array.from({ length: 25 }, (_, index) => {
            const sx = (index * 173 + seed % 211) % 930 + 15;
            const sy = (index * 83 + seed % 127) % 370 + 24;
            const size = index % 6 === 0 ? 7 : 3 + index % 3;
            return `<path d="M${sx} ${sy-size}q2 ${size-2} ${size} ${size}q-5 2-${size} ${size}q-2-5-${size}-${size}q5-2 ${size}-${size}Z" fill="${palette.light}" opacity=".${index%3+5}"/>`;
        }).join('')
        : Array.from({ length: 9 }, (_, index) => {
            const sx = (index * 131 + seed % 227) % 920 + 20;
            const sy = (index * 67 + seed % 103) % 330 + 45;
            return `<path d="M${sx} ${sy-4}q2 4 5 4-3 1-5 5-1-4-5-5 4-1 5-4Z" fill="${palette.light}" opacity=".75"/>`;
        }).join('');
    const clouds = `<g fill="#fffaf1" opacity="${night ? '.57' : '.86'}"><path d="M104 284q8-20 31-14 14-29 44-9 25-8 35 16 21 4 18 22H104q-12-6 0-15Z"/><path d="M678 322q8-18 28-14 12-25 39-8 22-7 31 14 18 3 16 19H678q-11-5 0-11Z"/></g>`;
    const sunOrMoon = night
        ? `<circle cx="${690-(seed%80)}" cy="${164+(seed%55)}" r="91" fill="${palette.light}" opacity=".16"/><path d="M${690-(seed%80)} ${105+(seed%55)}a59 59 0 1 0 44-42 50 50 0 0 1-44 42Z" fill="${palette.light}" stroke="#fff5da" stroke-width="3"/>`
        : `<circle cx="${690-(seed%90)}" cy="${163+(seed%48)}" r="51" fill="${palette.light}"/><circle cx="${677-(seed%90)}" cy="${151+(seed%48)}" r="40" fill="#fff9e5" opacity=".34"/><path d="M${690-(seed%90)-30} ${164+(seed%48)}q14-17 29 0t29 0" fill="none" stroke="#d39e70" stroke-opacity=".6" stroke-width="3"/>`;

    const distantTrees = forest
        ? `${drawTree(82, 638, 166, '#698b78', '#63816f')}${drawTree(185, 624, 120, '#77977c', '#63816f')}${drawTree(802, 630, 155, '#688a76', '#63816f')}${drawTree(892, 642, 116, '#7c9b7e', '#63816f')}`
        : `${drawTree(102, 661, 91, '#739575', '#63816f')}${drawTree(864, 657, 102, '#6d9075', '#63816f')}`;
    const houses = town
        ? `<g stroke="#8c6f77" stroke-width="5" stroke-linejoin="round"><path d="M93 557v-93l77-53 78 53v97Z" fill="#e2c29b"/><path d="m80 466 90-65 92 65" fill="none" stroke-width="8"/><path d="M739 561v-110l78-55 78 55v112Z" fill="#d6a890"/><path d="m727 456 90-65 91 65" fill="none" stroke-width="8"/></g><g fill="#fff1cc"><rect x="124" y="491" width="24" height="36" rx="10"/><rect x="191" y="491" width="24" height="36" rx="10"/><rect x="771" y="476" width="24" height="36" rx="10"/><rect x="839" y="476" width="24" height="36" rx="10"/></g>`
        : '';
    const window = indoors
        ? `<g transform="translate(665 192)"><path d="M-3-89h204v227H-3Z" fill="#a27c82" stroke="#8a6d77" stroke-width="8"/><path d="M12-73h174v193H12Z" fill="#a9cbd0" stroke="#f5e1c2" stroke-width="7"/><path d="M99-72v191M13 20h173" stroke="#fff2d5" stroke-width="8"/><path d="M-20-96q-41 39-18 116-21 82 11 126l33-9V-96Zm222 0q41 39 18 116 21 82-11 126l-33-9V-96Z" fill="#c78d91" opacity=".88"/><path d="M-34 148q113-23 231 0v20H-34Z" fill="#a07874"/></g>`
        : '';
    const weather = rainy
        ? `<g stroke="#d9ebed" stroke-width="4" stroke-linecap="round" opacity=".65">${Array.from({length:15},(_,i)=>{const rx=(i*83+seed%61)%950;const ry=180+(i*47)%350;return `<path d="M${rx} ${ry}l-15 28"/>`;}).join('')}</g>`
        : snowy
            ? Array.from({length:17},(_,i)=>{const sx=(i*71+seed%131)%950;const sy=145+(i*53)%500;return `<path d="M${sx-5} ${sy}h10m-5-5v10m-4-9 8 8m0-8-8 8" stroke="#fff9ed" stroke-width="2" stroke-linecap="round" opacity=".8"/>`;}).join('')
            : '';
    const littleBirds = flying || hasDreamWord(objectText, ['鳥', 'とり', 'bird'])
        ? `<g fill="none" stroke="${palette.accent}" stroke-width="4" stroke-linecap="round" opacity=".7"><path d="M176 233q14-15 28 0 14-15 28 0m24-59q11-12 22 0 11-12 22 0"/><path d="M744 245q12-13 24 0 12-13 24 0"/></g>`
        : '';
    const pathAndTracks = subject === 'train'
        ? `<path d="M245 960q135-216 235-351 106 135 235 351" fill="none" stroke="#6e6574" stroke-width="12"/><path d="M270 960q131-222 210-351 87 136 211 351" fill="none" stroke="#ddc9a8" stroke-width="5"/><path d="${Array.from({length:9},(_,i)=>{const yy=610+i*46;const half=28+i*15;return `M${480-half} ${yy}h${half*2}`;}).join('')}" fill="none" stroke="#8b7880" stroke-width="5"/>`
        : '';
    const foreground = `<g fill="none" stroke="#50775f" stroke-linecap="round" stroke-width="6"><path d="M40 960q22-91 5-142m4 72q-27-34-36-25m42 0q28-41 41-35M920 960q-16-100 4-162m-8 94q-27-35-43-32m43-8q28-42 42-36M196 960q-9-67 9-106m-3 62q-22-22-31-18"/></g><g fill="#f3d6a4"><circle cx="49" cy="818" r="7"/><circle cx="91" cy="853" r="6"/><circle cx="873" cy="853" r="7"/><circle cx="927" cy="798" r="6"/><circle cx="199" cy="854" r="5"/></g><g fill="#e4a5ab"><circle cx="43" cy="815" r="4"/><circle cx="870" cy="850" r="4"/><circle cx="924" cy="795" r="4"/></g>`;
    const hero = drawDreamSubject(subject, x, heroY, palette);
    const secondaryX = x + (seed % 2 ? 235 : -235);
    const supportingHero = secondarySubject
        ? drawDreamSubject(secondarySubject, secondaryX, heroY + 30, palette, .58)
        : '';
    const sceneLabel = escapeSvgText((analysis.summary || analysis.atmosphere || '夢の景色').slice(0, 180));
    const collage = style === 'collage' ? `<path d="m45 475 140-73 118 133-118 425H0Z" fill="#e69d88" opacity=".17"/><path d="m760 414 200 95v451H727Z" fill="#9c92b3" opacity=".19"/>` : '';
    const finish = style === 'cinematic'
        ? '<rect width="960" height="960" fill="#34334d" opacity=".13"/><path d="M0 0h960v140q-240-45-480 0T0 140Z" fill="#f4cd91" opacity=".08"/>'
        : style === 'watercolor' ? '<rect width="960" height="960" fill="#fff" opacity=".12"/>' : '';
    const texture = `<pattern id="paper" width="42" height="42" patternUnits="userSpaceOnUse"><circle cx="7" cy="12" r="1.2" fill="#fff" opacity=".34"/><circle cx="31" cy="32" r=".9" fill="#735e70" opacity=".12"/><path d="M17 4l3 1m8 24 4 1M3 37l3-1" stroke="#fff" stroke-opacity=".24" stroke-width="1"/></pattern>`;
    const styleEffects = style === 'watercolor' ? 'opacity=".035"' : 'opacity="0"';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 960" role="img" aria-labelledby="title desc"><title id="title">${sceneLabel}</title><desc id="desc">夢の分析結果から主役や風景、色を組み合わせて描いた絵本風のイラスト</desc><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${deepSky}"/><stop offset=".68" stop-color="${night ? '#8a788e' : '#f0d9cb'}"/><stop offset="1" stop-color="#f5e8d1"/></linearGradient><linearGradient id="haze" x2="0" y2="1"><stop stop-color="#fff6dc" stop-opacity=".0"/><stop offset="1" stop-color="#fff4dc" stop-opacity=".56"/></linearGradient>${texture}<filter id="softShadow" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur stdDeviation="13"/></filter></defs><rect width="960" height="960" fill="url(#sky)"/><circle cx="480" cy="440" r="315" fill="#fff0d0" opacity=".15" filter="url(#softShadow)"/>${stars}${sunOrMoon}${clouds}${weather}${land}${window}${distantTrees}${houses}${pathAndTracks}${collage}<path d="M0 ${horizon+20}q240-25 480 0t480 0v128H0Z" fill="url(#haze)" opacity=".48"/>${supportingHero}${hero}${littleBirds}${foreground}<rect width="960" height="960" fill="url(#paper)" opacity=".55"/><path d="M26 30q36-8 73 0m762 0q36-8 73 0M27 928q35 8 72 0m762 0q35 8 72 0" fill="none" stroke="#fff6df" stroke-opacity=".68" stroke-width="3" stroke-linecap="round"/>${finish}<rect width="960" height="960" fill="#fff" ${styleEffects}/><path d="M34 908q166-13 324 0t318 0 250 0" fill="none" stroke="#fff8e7" stroke-opacity=".48" stroke-width="3"/></svg>`;
}

// 夢の分析結果を使い、外部画像APIを呼ばずにSVGイラストを組み立てる。
app.post('/api/dream-image', async (req, res) => {
    const analysis = req.body?.analysis;
    const style = req.body?.style;
    if (!isDreamAnalysis(analysis)) {
        return res.status(400).json({ error: '夢の分析結果が正しくありません。もう一度お試しください。' });
    }
    if (!['storybook', 'cinematic', 'watercolor', 'collage'].includes(style)) {
        return res.status(400).json({ error: '絵のタッチを選び直してください。' });
    }
    const svg = createDreamSvg(analysis, style);
    res.set('Cache-Control', 'no-store');
    res.json({ image: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}` });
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
