(() => {
    const DATABASE_NAME = 'yume-no-shiori';
    const DATABASE_VERSION = 2;
    const CURRENT_ENTRY_KEY = 'latest';
    let databasePromise;

    function openDatabase() {
        if (!('indexedDB' in window)) {
            return Promise.reject(new Error('このブラウザーでは夢を保存できません。'));
        }
        if (!databasePromise) {
            databasePromise = new Promise((resolve, reject) => {
                const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
                request.onupgradeneeded = () => {
                    const database = request.result;
                    if (!database.objectStoreNames.contains('dreams')) {
                        const dreams = database.createObjectStore('dreams', { keyPath: 'id' });
                        dreams.createIndex('createdAt', 'createdAt');
                    } else {
                        const dreams = request.transaction.objectStore('dreams');
                        if (!dreams.indexNames.contains('createdAt')) dreams.createIndex('createdAt', 'createdAt');
                    }
                    if (!database.objectStoreNames.contains('current')) {
                        database.createObjectStore('current', { keyPath: 'key' });
                    }
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error || new Error('データベースを開けません。'));
            });
        }
        return databasePromise;
    }

    function requestValue(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error || new Error('データを読み込めませんでした。'));
        });
    }

    async function runTransaction(storeName, mode, action) {
        const database = await openDatabase();
        return new Promise((resolve, reject) => {
            const transaction = database.transaction(storeName, mode);
            const request = action(transaction.objectStore(storeName));
            let result;
            if (request) request.onsuccess = () => { result = request.result; };
            transaction.oncomplete = () => resolve(result);
            transaction.onerror = () => reject(transaction.error || request?.error || new Error('処理を完了できませんでした。'));
            transaction.onabort = () => reject(transaction.error || request?.error || new Error('処理を完了できませんでした。'));
        });
    }

    async function getRecord(storeName, key) {
        const database = await openDatabase();
        const transaction = database.transaction(storeName, 'readonly');
        return requestValue(transaction.objectStore(storeName).get(key));
    }

    async function getDreams() {
        const database = await openDatabase();
        const transaction = database.transaction('dreams', 'readonly');
        const entries = await requestValue(transaction.objectStore('dreams').getAll());
        return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    function setCurrentEntry(entry) {
        return runTransaction('current', 'readwrite', (store) => store.put({ key: CURRENT_ENTRY_KEY, entry }));
    }

    async function getCurrentEntry() {
        const record = await getRecord('current', CURRENT_ENTRY_KEY);
        return record?.entry || null;
    }

    async function updateArchiveCount() {
        const count = document.getElementById('archiveCount');
        if (!count) return;
        try {
            count.textContent = (await getDreams()).length;
        } catch {
            count.textContent = '0';
        }
    }

    function hashText(value) {
        let hash = 2166136261;
        for (let index = 0; index < value.length; index += 1) {
            hash ^= value.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
    }

    function escapeXml(value) {
        return value.replace(/[&<>"']/g, (character) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
        })[character]);
    }

    function createDreamIllustration(dreamText, style, variation) {
        const palettes = {
            storybook: { sky: '#292743', dusk: '#675275', glow: '#e2a18c', light: '#ffe6b7', far: '#56506e', near: '#282b45', water: '#33455a', accent: '#e9b28f' },
            cinematic: { sky: '#131d33', dusk: '#39405f', glow: '#bd7784', light: '#f4c995', far: '#39435f', near: '#1b293d', water: '#203c50', accent: '#efa67f' },
            watercolor: { sky: '#5d5576', dusk: '#b18a9b', glow: '#edb99d', light: '#fff0cf', far: '#81768e', near: '#4a5369', water: '#738595', accent: '#f4c1a4' },
            collage: { sky: '#35304d', dusk: '#94687f', glow: '#e2a17e', light: '#ffe1a4', far: '#62506d', near: '#30354e', water: '#42546a', accent: '#f3b28c' },
        };
        const colors = palettes[style] || palettes.storybook;
        const random = (() => {
            let state = hashText(`${dreamText}:${style}:${variation}`) || 1;
            return () => {
                state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
                return state / 4294967296;
            };
        })();
        const sea = /海|波|水|湖|川|船|魚|泳|雨|水辺/.test(dreamText);
        const train = /電車|列車|汽車|駅|線路|バス/.test(dreamText);
        const cat = /猫|ねこ|ネコ/.test(dreamText);
        const bird = /鳥|羽|翼|飛ん|飛行|空を飛/.test(dreamText);
        const forest = /森|木|林|山|草原/.test(dreamText);
        const house = /家|部屋|窓|扉|建物|学校/.test(dreamText);
        const flowers = /花|庭|植物/.test(dreamText);
        const stars = Array.from({ length: 34 }, () => {
            const x = Math.round(random() * 960);
            const y = Math.round(45 + random() * 420);
            const radius = (random() * 2.2 + .7).toFixed(1);
            const opacity = (random() * .55 + .25).toFixed(2);
            return `<circle cx="${x}" cy="${y}" r="${radius}" fill="#fff4d8" opacity="${opacity}"/>`;
        }).join('');
        const clouds = Array.from({ length: 3 }, (_, index) => {
            const x = Math.round(95 + random() * 760);
            const y = Math.round(160 + random() * 190);
            const opacity = (random() * .14 + .06).toFixed(2);
            return `<path d="M${x} ${y}q20-22 41 0 18-27 42-3 28-8 39 13H${x}Z" fill="#f7d9d1" opacity="${opacity}"/>`;
        }).join('');

        const horizon = sea
            ? `<path d="M0 555q120-34 240 0t240 0 240 0 240 0v405H0Z" fill="${colors.water}"/><path d="M0 604q130-32 260 0t260 0 260 0 180 0M0 687q110-25 220 0t220 0 220 0 220 0M0 785q140-30 280 0t280 0 280 0 120 0" fill="none" stroke="${colors.accent}" stroke-opacity=".4" stroke-width="3"/>`
            : `<path d="M0 626 150 445l94 102 157-206 136 196 120-123 163 177 82-82 58 91v360H0Z" fill="${colors.far}"/><path d="M0 701q139-83 283-8t286-4 391 16v255H0Z" fill="${colors.near}"/>`;

        const trainArt = train
            ? `<g transform="translate(225 540)"><path d="M0 82h428l-26 92H31Z" fill="#25263f" opacity=".55"/><path d="M34 0h315q42 0 53 43l12 78H0V39Q0 0 34 0Z" fill="${colors.accent}"/><path d="M18 48h55v47H18Zm73 0h57v47H91Zm75 0h57v47h-57Zm75 0h57v47h-57Zm75 0h55v47h-55Z" fill="#34334e" opacity=".88"/><path d="M0 112h414" stroke="#fff0d1" stroke-width="8" opacity=".75"/><circle cx="85" cy="126" r="13" fill="#24283f"/><circle cx="329" cy="126" r="13" fill="#24283f"/><path d="M-8 187h455m-420 0 28-15m59 15 28-15m59 15 28-15m59 15 28-15m59 15 28-15" stroke="${colors.accent}" stroke-opacity=".7" stroke-width="4"/></g>`
            : '';
        const catArt = cat
            ? `<g transform="translate(705 603)" fill="#25253f"><path d="M22 80q-23-21-16-53L9 0l22 15Q54 4 78 16L97 0l8 31q10 38-16 57-28 21-67-8Z"/><ellipse cx="55" cy="95" rx="39" ry="47"/><path d="M80 125q54 2 45-42-4-16 7-25 15 40-4 66-17 22-51 15Z"/></g><circle cx="750" cy="646" r="3" fill="${colors.light}"/><circle cx="779" cy="646" r="3" fill="${colors.light}"/>`
            : '';
        const birdArt = bird
            ? `<g fill="none" stroke="${colors.light}" stroke-width="5" stroke-linecap="round" opacity=".78"><path d="M190 270q30-31 60 0 30-31 60 0"/><path d="M590 190q24-25 48 0 24-25 48 0"/><path d="M420 350q18-20 36 0 18-20 36 0"/></g>`
            : '';
        const forestArt = forest
            ? Array.from({ length: 8 }, (_, index) => {
                const x = 35 + index * 128 + Math.round(random() * 38);
                const y = 675 + Math.round(random() * 75);
                const size = 48 + Math.round(random() * 42);
                return `<g transform="translate(${x} ${y})"><path d="M${size / 2} 0 0 ${size}h${size}Z" fill="${index % 2 ? colors.far : colors.near}"/><path d="M${size / 2} ${size * .55}v${size * .72}" stroke="#29283f" stroke-width="9"/></g>`;
            }).join('')
            : '';
        const houseArt = house
            ? `<g transform="translate(338 535)"><path d="m0 86 142-112 142 112v176H0Z" fill="#55445f"/><path d="m-20 88 162-132L304 88" fill="none" stroke="${colors.accent}" stroke-width="18" stroke-linejoin="round"/><rect x="38" y="112" width="65" height="72" fill="${colors.light}" opacity=".8"/><rect x="176" y="112" width="65" height="72" fill="${colors.light}" opacity=".8"/><rect x="118" y="146" width="49" height="66" fill="#29263f"/></g>`
            : '';
        const flowerArt = flowers
            ? Array.from({ length: 13 }, (_, index) => {
                const x = 35 + index * 76 + Math.round(random() * 20);
                const y = 830 - Math.round(random() * 100);
                return `<g transform="translate(${x} ${y})"><path d="M0 8v62" stroke="#87927d" stroke-width="4"/><circle cx="0" cy="0" r="8" fill="${index % 2 ? colors.accent : colors.light}"/><circle cx="-8" cy="0" r="5" fill="${colors.accent}"/><circle cx="8" cy="0" r="5" fill="${colors.accent}"/><circle cy="-8" r="5" fill="${colors.accent}"/><circle cy="8" r="5" fill="${colors.accent}"/></g>`;
            }).join('')
            : '';
        const collageShapes = style === 'collage'
            ? `<path d="M0 510 285 470 365 960H0Z" fill="#d58b79" opacity=".24"/><path d="m640 490 320 30v440H710Z" fill="#aaa0bd" opacity=".23"/><path d="m390 0 115 0-32 230-128-35Z" fill="#efc09a" opacity=".17"/>`
            : '';
        const title = escapeXml(dreamText.slice(0, 100));
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 960" role="img" aria-label="${title}"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${colors.sky}"/><stop offset=".68" stop-color="${colors.dusk}"/><stop offset="1" stop-color="${colors.glow}"/></linearGradient><radialGradient id="halo"><stop stop-color="${colors.light}" stop-opacity=".48"/><stop offset="1" stop-color="${colors.light}" stop-opacity="0"/></radialGradient><filter id="soft"><feGaussianBlur stdDeviation="22"/></filter><pattern id="grain" width="29" height="29" patternUnits="userSpaceOnUse"><circle cx="3" cy="7" r="1" fill="#fff" opacity=".15"/><circle cx="21" cy="19" r="1" fill="#fff" opacity=".12"/></pattern></defs><rect width="960" height="960" fill="url(#sky)"/><circle cx="710" cy="236" r="190" fill="url(#halo)" filter="url(#soft)"/><circle cx="710" cy="236" r="59" fill="${colors.light}"/><circle cx="735" cy="215" r="56" fill="${colors.dusk}" opacity=".75"/>${stars}${clouds}${birdArt}${horizon}${collageShapes}${forestArt}${houseArt}${trainArt}${catArt}${flowerArt}<rect width="960" height="960" fill="url(#grain)" opacity=".44"/><path d="M25 25h48M25 25v48m862-48h48m0 0v48M25 887v48m0 0h48m862-48v48m0 0h-48" fill="none" stroke="${colors.light}" stroke-opacity=".45" stroke-width="2"/></svg>`;
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }

    async function postDreamImage(dreamText, style) {
        // 夢の文章を外部サービスへ送らず、ブラウザー内でイラストを組み立てる。
        const variation = `${Date.now()}-${Math.random()}`;
        return createDreamIllustration(dreamText, style, variation);
    }

    function createEntry(dreamText, style, image, dreamDate = '') {
        return {
            id: `dream-${Date.now()}-${Math.random().toString(16).slice(2)}`,
            dreamText,
            style,
            image,
            dreamDate,
            createdAt: new Date().toISOString(),
        };
    }

    function formatDate(value) {
        return new Intl.DateTimeFormat('ja-JP', {
            year: 'numeric', month: 'long', day: 'numeric',
        }).format(new Date(value));
    }

    function formatDreamDate(entry) {
        if (entry.dreamDate === '') return '日付未設定';
        if (entry.dreamDate) return formatDate(`${entry.dreamDate}T00:00:00`);
        // 夢の日付を持たない旧記録は、作成日を表示する。
        return formatDate(entry.createdAt);
    }

    function localDateValue(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function initializeCreatePage() {
        const form = document.getElementById('dreamFormElement');
        if (!form) return;

        const dreamText = document.getElementById('dreamText');
        const dreamDate = document.getElementById('dreamDate');
        const createButton = document.getElementById('createButton');
        const loadingMessage = document.getElementById('loadingMessage');
        const errorMessage = document.getElementById('errorMessage');
        const characterCount = document.getElementById('characterCount');
        const styleInputs = [...document.querySelectorAll('.style-option input')];

        function updateStyleSelection() {
            document.querySelectorAll('.style-option').forEach((option) => {
                option.classList.toggle('selected', option.querySelector('input').checked);
            });
        }

        if (new URLSearchParams(window.location.search).get('new') === '1') form.reset();
        if (!dreamDate.value) dreamDate.value = localDateValue();
        characterCount.textContent = dreamText.value.length;
        updateStyleSelection();
        dreamText.addEventListener('input', () => { characterCount.textContent = dreamText.value.length; });
        styleInputs.forEach((input) => input.addEventListener('change', updateStyleSelection));

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (!form.reportValidity()) return;

            const text = dreamText.value.trim();
            if (!text) {
                errorMessage.textContent = '夢のかけらをひとことでも入力してください。';
                errorMessage.hidden = false;
                dreamText.focus();
                return;
            }

            errorMessage.hidden = true;
            loadingMessage.hidden = false;
            createButton.disabled = true;
            createButton.classList.add('is-loading');

            const style = new FormData(form).get('style');
            try {
                const image = await postDreamImage(text, style);
                const entry = createEntry(text, style, image, dreamDate.value);
                await setCurrentEntry(entry);
                window.location.href = `result.html?id=${encodeURIComponent(entry.id)}`;
            } catch (error) {
                errorMessage.textContent = error.message || '通信に失敗しました。時間をおいてもう一度お試しください。';
                errorMessage.hidden = false;
            } finally {
                loadingMessage.hidden = true;
                createButton.disabled = false;
                createButton.classList.remove('is-loading');
            }
        });
    }

    function initializeResultPage() {
        const resultSection = document.getElementById('resultSection');
        if (!resultSection) return;

        const missingEntry = document.getElementById('missingEntry');
        const loadingMessage = document.getElementById('loadingMessage');
        const errorMessage = document.getElementById('errorMessage');
        const saveButton = document.getElementById('saveButton');
        const regenerateButton = document.getElementById('regenerateButton');
        const savedMessage = document.getElementById('savedMessage');
        let currentEntry = null;
        let isSaved = false;

        function renderEntry(entry) {
            currentEntry = entry;
            document.getElementById('resultImage').src = entry.image;
            document.getElementById('resultDate').textContent = `夢を見た日：${formatDreamDate(entry)}`;
            document.getElementById('resultDream').textContent = `「${entry.dreamText}」`;
            resultSection.hidden = false;
            missingEntry.hidden = true;
            saveButton.disabled = isSaved;
            saveButton.innerHTML = isSaved
                ? '<span aria-hidden="true">✓</span> 画集に保存済み'
                : '<span aria-hidden="true">＋</span> 夢の画集にしまう';
            savedMessage.textContent = '画集にしまいました。あとからいつでも見返せます。';
            savedMessage.hidden = !isSaved;
        }

        async function loadEntry() {
            try {
                const requestedId = new URLSearchParams(window.location.search).get('id');
                if (requestedId) {
                    currentEntry = await getRecord('dreams', requestedId);
                    if (!currentEntry) {
                        const latest = await getCurrentEntry();
                        if (latest?.id === requestedId) currentEntry = latest;
                    }
                } else {
                    currentEntry = await getCurrentEntry();
                }
                if (!currentEntry) {
                    missingEntry.hidden = false;
                    return;
                }
                isSaved = Boolean(await getRecord('dreams', currentEntry.id));
                renderEntry(currentEntry);
            } catch (error) {
                missingEntry.hidden = false;
                const message = missingEntry.querySelector('p');
                message.textContent = error.message || 'このブラウザーでは夢を表示できません。';
            }
        }

        saveButton.addEventListener('click', async () => {
            if (!currentEntry || isSaved) return;
            saveButton.disabled = true;
            try {
                await runTransaction('dreams', 'readwrite', (store) => store.put(currentEntry));
                isSaved = true;
                renderEntry(currentEntry);
                await updateArchiveCount();
            } catch (error) {
                saveButton.disabled = false;
                savedMessage.textContent = error.message || '保存できませんでした。ブラウザーの空き容量を確認してください。';
                savedMessage.hidden = false;
            }
        });

        regenerateButton.addEventListener('click', async () => {
            if (!currentEntry) return;
            errorMessage.hidden = true;
            loadingMessage.hidden = false;
            regenerateButton.disabled = true;
            saveButton.disabled = true;
            try {
                const image = await postDreamImage(currentEntry.dreamText, currentEntry.style);
                const dreamDate = currentEntry.dreamDate ?? localDateValue(new Date(currentEntry.createdAt));
                const entry = createEntry(currentEntry.dreamText, currentEntry.style, image, dreamDate);
                await setCurrentEntry(entry);
                isSaved = false;
                window.history.replaceState(null, '', `result.html?id=${encodeURIComponent(entry.id)}`);
                renderEntry(entry);
            } catch (error) {
                errorMessage.textContent = error.message || '通信に失敗しました。時間をおいてもう一度お試しください。';
                errorMessage.hidden = false;
                saveButton.disabled = isSaved;
            } finally {
                loadingMessage.hidden = true;
                regenerateButton.disabled = false;
            }
        });

        loadEntry();
    }

    function createArchiveCard(entry) {
        const card = document.createElement('article');
        card.className = 'archive-card';

        const image = document.createElement('img');
        image.src = entry.image;
        image.alt = '夢をもとに作った絵';
        image.loading = 'lazy';

        const details = document.createElement('div');
        details.className = 'archive-card-details';
        const date = document.createElement('p');
        date.className = 'archive-card-date';
        date.textContent = `夢を見た日：${formatDreamDate(entry)}`;
        const dream = document.createElement('p');
        dream.className = 'archive-card-text';
        dream.textContent = entry.dreamText;
        details.append(date, dream);

        const actions = document.createElement('div');
        actions.className = 'archive-card-actions';
        const view = document.createElement('button');
        view.type = 'button';
        view.className = 'archive-view';
        view.textContent = 'ひらく';
        view.dataset.action = 'view';
        view.dataset.id = entry.id;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'archive-delete';
        remove.textContent = '削除';
        remove.dataset.action = 'delete';
        remove.dataset.id = entry.id;
        actions.append(view, remove);
        card.append(image, details, actions);
        return card;
    }

    function initializeArchivePage() {
        const archiveGrid = document.getElementById('archiveGrid');
        if (!archiveGrid) return;

        const emptyArchive = document.getElementById('emptyArchive');
        const clearButton = document.getElementById('clearArchive');
        const archiveError = document.getElementById('archiveError');

        async function renderArchive() {
            try {
                const entries = await getDreams();
                archiveGrid.replaceChildren(...entries.map(createArchiveCard));
                document.getElementById('archiveCount').textContent = entries.length;
                emptyArchive.hidden = entries.length > 0;
                clearButton.hidden = entries.length === 0;
                archiveError.hidden = true;
            } catch (error) {
                archiveError.textContent = error.message || '画集を読み込めませんでした。';
                archiveError.hidden = false;
            }
        }

        archiveGrid.addEventListener('click', async (event) => {
            const button = event.target.closest('button[data-action]');
            if (!button) return;
            try {
                if (button.dataset.action === 'view') {
                    const entry = await getRecord('dreams', button.dataset.id);
                    if (!entry) return;
                    await setCurrentEntry(entry);
                    window.location.href = `result.html?id=${encodeURIComponent(entry.id)}`;
                    return;
                }
                const entry = await getRecord('dreams', button.dataset.id);
                if (!entry) return;
                const preview = entry.dreamText.length > 42
                    ? `${entry.dreamText.slice(0, 42)}…`
                    : entry.dreamText;
                if (!window.confirm(`この夢の記録を削除しますか？\n\n「${preview}」`)) return;
                await runTransaction('dreams', 'readwrite', (store) => store.delete(button.dataset.id));
                await renderArchive();
            } catch (error) {
                archiveError.textContent = error.message || '操作を完了できませんでした。';
                archiveError.hidden = false;
            }
        });

        clearButton.addEventListener('click', async () => {
            if (!window.confirm('保存した夢をすべて消去しますか？')) return;
            try {
                await runTransaction('dreams', 'readwrite', (store) => store.clear());
                await renderArchive();
            } catch (error) {
                archiveError.textContent = error.message || '画集を消去できませんでした。';
                archiveError.hidden = false;
            }
        });

        renderArchive();
    }

    document.addEventListener('DOMContentLoaded', () => {
        updateArchiveCount();
        initializeCreatePage();
        initializeResultPage();
        initializeArchivePage();
    });
})();
