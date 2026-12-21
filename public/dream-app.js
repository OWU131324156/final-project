(() => {
    const DATABASE_NAME = 'yume-no-shiori';
    const DATABASE_VERSION = 2;
    const CURRENT_ENTRY_KEY = 'latest';
    const SCENE_WIDTH = 1200;
    const SCENE_HEIGHT = 800;
    let databasePromise;

    const ASSET_CATEGORIES = [
        { id: 'backgrounds', label: '背景', instruction: '背景を選ぶと、絵の下地が変わります。', kind: 'background' },
        { id: 'people', label: '人', instruction: '人物をタップすると、絵の中に追加されます。', kind: 'sticker' },
        { id: 'animals', label: '動物', instruction: '動物をタップすると、絵の真ん中に追加されます。', kind: 'sticker' },
        { id: 'foods', label: '食べ物', instruction: '食べ物をタップすると、絵の真ん中に追加されます。', kind: 'sticker' },
        { id: 'vehicles', label: '乗り物', instruction: '乗り物をタップすると、絵の真ん中に追加されます。', kind: 'sticker' },
        { id: 'objects', label: '小物', instruction: '小物をタップすると、絵の真ん中に追加されます。', kind: 'sticker' },
        { id: 'other', label: 'その他', instruction: '好きな素材をタップして、夢の絵に追加しましょう。', kind: 'sticker' },
    ];

    const ASSETS = {
        backgrounds: [
            { id: 'beach', name: '海辺', src: 'assets/backgrounds/beach.svg' },
            { id: 'forest', name: '森', src: 'assets/backgrounds/forest.svg' },
            { id: 'sky', name: '星空', src: 'assets/backgrounds/sky.svg' },
            { id: 'town', name: '街', src: 'assets/backgrounds/town.svg' },
            { id: 'mountain', name: '山', src: 'assets/backgrounds/mountain.svg' },
            { id: 'snowy', name: '雪景色', src: 'assets/backgrounds/snowy.svg' },
            { id: 'bedroom', name: 'お部屋', src: 'assets/backgrounds/bedroom.svg' },
            { id: 'underwater', name: '海の中', src: 'assets/backgrounds/underwater.svg' },
            { id: 'garden', name: '花畑', src: 'assets/backgrounds/garden.svg' },
            { id: 'desert', name: '砂漠', src: 'assets/backgrounds/desert.svg' },
        ],
        people: [
            { id: 'child', name: 'こども', src: 'assets/people/child.svg' },
            { id: 'young-woman', name: '若い女性', src: 'assets/people/young-woman.svg' },
            { id: 'young-man', name: '若い男性', src: 'assets/people/young-man.svg' },
            { id: 'adult', name: '大人', src: 'assets/people/adult.svg' },
            { id: 'elder-woman', name: '年配の女性', src: 'assets/people/elder-woman.svg' },
            { id: 'elder-man', name: '年配の男性', src: 'assets/people/elder-man.svg' },
        ],
        animals: [
            { id: 'cat', name: 'ねこ', src: 'assets/stickers/cat.svg' },
            { id: 'dog', name: 'いぬ', src: 'assets/stickers/dog.svg' },
            { id: 'rabbit', name: 'うさぎ', src: 'assets/stickers/rabbit.svg' },
            { id: 'bird', name: 'ことり', src: 'assets/stickers/bird.svg' },
            { id: 'fox', name: 'きつね', src: 'assets/stickers/fox.svg' },
            { id: 'bear', name: 'くま', src: 'assets/stickers/bear.svg' },
            { id: 'fish', name: 'さかな', src: 'assets/stickers/fish.svg' },
            { id: 'turtle', name: 'かめ', src: 'assets/stickers/turtle.svg' },
            { id: 'butterfly', name: 'ちょうちょ', src: 'assets/stickers/butterfly.svg' },
            { id: 'owl', name: 'ふくろう', src: 'assets/stickers/owl.svg' },
        ],
        foods: [
            { id: 'cake', name: 'ケーキ', src: 'assets/stickers/cake.svg' },
            { id: 'bread', name: 'パン', src: 'assets/stickers/bread.svg' },
            { id: 'apple', name: 'りんご', src: 'assets/stickers/apple.svg' },
            { id: 'grapes', name: 'ぶどう', src: 'assets/stickers/grapes.svg' },
            { id: 'strawberry', name: 'いちご', src: 'assets/stickers/strawberry.svg' },
            { id: 'orange', name: 'オレンジ', src: 'assets/stickers/orange.svg' },
            { id: 'sushi', name: 'おすし', src: 'assets/stickers/sushi.svg' },
            { id: 'pizza', name: 'ピザ', src: 'assets/stickers/pizza.svg' },
            { id: 'icecream', name: 'アイス', src: 'assets/stickers/icecream.svg' },
            { id: 'donut', name: 'ドーナツ', src: 'assets/stickers/donut.svg' },
        ],
        vehicles: [
            { id: 'train', name: '電車', src: 'assets/stickers/train.svg' },
            { id: 'car', name: '車', src: 'assets/stickers/car.svg' },
            { id: 'airplane', name: '飛行機', src: 'assets/stickers/airplane.svg' },
            { id: 'boat', name: '船', src: 'assets/stickers/boat.svg' },
            { id: 'bus', name: 'バス', src: 'assets/stickers/bus.svg' },
            { id: 'bicycle', name: '自転車', src: 'assets/stickers/bicycle.svg' },
            { id: 'rocket', name: 'ロケット', src: 'assets/stickers/rocket.svg' },
            { id: 'hotairballoon', name: '気球', src: 'assets/stickers/hotairballoon.svg' },
            { id: 'scooter', name: 'スクーター', src: 'assets/stickers/scooter.svg' },
            { id: 'submarine', name: '潜水艦', src: 'assets/stickers/submarine.svg' },
        ],
        objects: [
            { id: 'book', name: '本', src: 'assets/stickers/book.svg' },
            { id: 'clock', name: '時計', src: 'assets/stickers/clock.svg' },
            { id: 'umbrella', name: '傘', src: 'assets/stickers/umbrella.svg' },
            { id: 'balloon', name: '風船', src: 'assets/stickers/balloon.svg' },
            { id: 'lamp', name: 'ランプ', src: 'assets/stickers/lamp.svg' },
            { id: 'key', name: 'かぎ', src: 'assets/stickers/key.svg' },
            { id: 'hat', name: 'ぼうし', src: 'assets/stickers/hat.svg' },
            { id: 'camera', name: 'カメラ', src: 'assets/stickers/camera.svg' },
            { id: 'teacup', name: 'ティーカップ', src: 'assets/stickers/teacup.svg' },
            { id: 'magicwand', name: '魔法のつえ', src: 'assets/stickers/magicwand.svg' },
        ],
        other: [
            { id: 'moon', name: '月', src: 'assets/stickers/moon.svg' },
            { id: 'star', name: '星', src: 'assets/stickers/star.svg' },
            { id: 'rainbow', name: '虹', src: 'assets/stickers/rainbow.svg' },
            { id: 'flower', name: '花', src: 'assets/stickers/flower.svg' },
            { id: 'cloud', name: '雲', src: 'assets/stickers/cloud.svg' },
            { id: 'planet', name: '惑星', src: 'assets/stickers/planet.svg' },
            { id: 'comet', name: 'すい星', src: 'assets/stickers/comet.svg' },
            { id: 'leaf', name: '葉っぱ', src: 'assets/stickers/leaf.svg' },
            { id: 'mushroom', name: 'きのこ', src: 'assets/stickers/mushroom.svg' },
            { id: 'shell', name: '貝がら', src: 'assets/stickers/shell.svg' },
        ],
    };
    const ASSET_BY_ID = new Map(Object.values(ASSETS).flat().map((asset) => [asset.id, asset]));
    const imageCache = new Map();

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

    function createEntry(dreamText, image, dreamDate, backgroundId, items) {
        return {
            id: `dream-${Date.now()}-${Math.random().toString(16).slice(2)}`,
            dreamText,
            dreamDate,
            image,
            background: backgroundId,
            items,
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
        return formatDate(entry.createdAt);
    }

    function localDateValue(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function loadImage(asset) {
        if (!imageCache.has(asset.src)) {
            const promise = new Promise((resolve, reject) => {
                const image = new Image();
                image.onload = () => resolve(image);
                image.onerror = () => reject(new Error(`画像素材「${asset.name}」を読み込めませんでした。`));
                image.src = asset.src;
            });
            imageCache.set(asset.src, promise);
        }
        return imageCache.get(asset.src);
    }

    function composeScene(backgroundId, items) {
        const background = ASSET_BY_ID.get(backgroundId);
        if (!background) return Promise.reject(new Error('背景を選び直してください。'));

        return Promise.all([
            loadImage(background),
            ...items.map((item) => {
                const asset = ASSET_BY_ID.get(item.assetId);
                if (!asset) throw new Error('絵に使った素材が見つかりません。');
                return loadImage(asset);
            }),
        ]).then((images) => {
            const canvas = document.createElement('canvas');
            canvas.width = SCENE_WIDTH;
            canvas.height = SCENE_HEIGHT;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('絵をまとめられませんでした。');

            const backgroundImage = images[0];
            const scale = Math.max(SCENE_WIDTH / backgroundImage.naturalWidth, SCENE_HEIGHT / backgroundImage.naturalHeight);
            const width = backgroundImage.naturalWidth * scale;
            const height = backgroundImage.naturalHeight * scale;
            context.drawImage(backgroundImage, (SCENE_WIDTH - width) / 2, (SCENE_HEIGHT - height) / 2, width, height);

            items.forEach((item, index) => {
                const image = images[index + 1];
                const itemWidth = SCENE_WIDTH * item.size / 100;
                const itemHeight = itemWidth * image.naturalHeight / image.naturalWidth;
                const x = SCENE_WIDTH * item.x / 100 - itemWidth / 2;
                const y = SCENE_HEIGHT * item.y / 100 - itemHeight / 2;
                context.drawImage(image, x, y, itemWidth, itemHeight);
            });

            return canvas.toDataURL('image/jpeg', 0.9);
        });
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
        const assetGrid = document.getElementById('assetGrid');
        const instruction = document.getElementById('assetInstruction');
        const sceneStage = document.getElementById('sceneStage');
        const sceneBackground = document.getElementById('sceneBackground');
        const sceneItems = document.getElementById('sceneItems');
        const sceneCount = document.getElementById('sceneCount');
        const emptyNote = document.getElementById('sceneEmptyNote');
        const sizeControl = document.getElementById('itemSize');
        const sizeValue = document.getElementById('itemSizeValue');
        const selectedItemName = document.getElementById('selectedItemName');
        const deleteItemButton = document.getElementById('deleteItemButton');
        const tabs = [...document.querySelectorAll('.category-tab')];

        const state = {
            category: 'backgrounds',
            backgroundId: 'beach',
            items: [],
            selectedItemId: null,
            activeDrag: null,
        };

        function renderAssets() {
            const category = ASSET_CATEGORIES.find((item) => item.id === state.category);
            const assets = ASSETS[state.category];
            instruction.textContent = `${category.instruction}（全${assets.length}種類）`;
            assetGrid.setAttribute('aria-label', `${category.label}の一覧`);
            assetGrid.replaceChildren(...assets.map((asset) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'asset-choice';
                button.dataset.assetId = asset.id;
                button.dataset.kind = category.kind;
                const isSelectedBackground = category.kind === 'background' && state.backgroundId === asset.id;
                button.classList.toggle('is-selected', isSelectedBackground);
                button.setAttribute('aria-pressed', String(isSelectedBackground));

                const image = document.createElement('img');
                image.src = asset.src;
                image.alt = '';
                image.loading = 'lazy';
                const name = document.createElement('span');
                name.textContent = asset.name;
                button.append(image, name);
                return button;
            }));
        }

        function updateSelectedItemControls() {
            const selected = state.items.find((item) => item.instanceId === state.selectedItemId);
            sizeControl.disabled = !selected;
            deleteItemButton.disabled = !selected;
            if (!selected) {
                selectedItemName.textContent = '素材を選ぶと大きさを変えられます';
                sizeValue.textContent = '—';
                return;
            }
            const asset = ASSET_BY_ID.get(selected.assetId);
            selectedItemName.textContent = `${asset.name}を選択中`;
            sizeControl.value = selected.size;
            sizeValue.textContent = `${selected.size}%`;
        }

        function applyItemPosition(button, item) {
            button.style.left = `${item.x}%`;
            button.style.top = `${item.y}%`;
            button.style.width = `${item.size}%`;
        }

        function renderSceneItems() {
            sceneBackground.src = ASSET_BY_ID.get(state.backgroundId).src;
            sceneItems.replaceChildren(...state.items.map((item) => {
                const asset = ASSET_BY_ID.get(item.assetId);
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'placed-item';
                button.classList.toggle('is-selected', item.instanceId === state.selectedItemId);
                button.setAttribute('aria-pressed', String(item.instanceId === state.selectedItemId));
                button.setAttribute('aria-label', `${asset.name}。ドラッグして移動。矢印キーでも動かせます。`);
                button.dataset.itemId = item.instanceId;
                const image = document.createElement('img');
                image.src = asset.src;
                image.alt = '';
                image.draggable = false;
                button.append(image);
                applyItemPosition(button, item);
                return button;
            }));
            sceneCount.textContent = `素材 ${state.items.length}こ`;
            emptyNote.hidden = state.items.length > 0;
            updateSelectedItemControls();
        }

        function chooseCategory(categoryId) {
            state.category = categoryId;
            tabs.forEach((tab) => {
                const isActive = tab.dataset.category === categoryId;
                tab.classList.toggle('is-active', isActive);
                tab.setAttribute('aria-selected', String(isActive));
            });
            renderAssets();
        }

        function addItem(asset) {
            const index = state.items.length;
            const positionOffsets = [-12, 0, 12];
            const item = {
                instanceId: `item-${Date.now()}-${Math.random().toString(16).slice(2)}`,
                assetId: asset.id,
                x: Math.max(12, Math.min(88, 50 + positionOffsets[index % 3])),
                y: Math.max(16, Math.min(84, 48 + ((index % 4) - 1.5) * 9)),
                size: 20,
            };
            state.items.push(item);
            state.selectedItemId = item.instanceId;
            renderSceneItems();
        }

        function deleteSelectedItem() {
            if (!state.selectedItemId) return;
            state.items = state.items.filter((item) => item.instanceId !== state.selectedItemId);
            state.selectedItemId = null;
            renderSceneItems();
        }

        function clamp(value, min, max) {
            return Math.max(min, Math.min(max, value));
        }

        if (new URLSearchParams(window.location.search).get('new') === '1') form.reset();
        if (!dreamDate.value) dreamDate.value = localDateValue();
        characterCount.textContent = dreamText.value.length;
        dreamText.addEventListener('input', () => { characterCount.textContent = dreamText.value.length; });

        tabs.forEach((tab) => tab.addEventListener('click', () => chooseCategory(tab.dataset.category)));
        assetGrid.addEventListener('click', (event) => {
            const button = event.target.closest('button[data-asset-id]');
            if (!button) return;
            const asset = ASSET_BY_ID.get(button.dataset.assetId);
            if (!asset) return;
            const category = ASSET_CATEGORIES.find((item) => item.id === state.category);
            if (category.kind === 'background') {
                state.backgroundId = asset.id;
                renderAssets();
                renderSceneItems();
            } else {
                addItem(asset);
            }
        });

        sceneItems.addEventListener('pointerdown', (event) => {
            const button = event.target.closest('.placed-item');
            if (!button) return;
            const item = state.items.find((candidate) => candidate.instanceId === button.dataset.itemId);
            if (!item) return;
            event.preventDefault();
            state.selectedItemId = item.instanceId;
            sceneItems.querySelectorAll('.placed-item').forEach((placed) => {
                const selected = placed.dataset.itemId === state.selectedItemId;
                placed.classList.toggle('is-selected', selected);
                placed.setAttribute('aria-pressed', String(selected));
            });
            updateSelectedItemControls();
            const bounds = sceneStage.getBoundingClientRect();
            const itemCenterX = bounds.left + bounds.width * item.x / 100;
            const itemCenterY = bounds.top + bounds.height * item.y / 100;
            state.activeDrag = {
                item,
                button,
                pointerId: event.pointerId,
                offsetX: event.clientX - itemCenterX,
                offsetY: event.clientY - itemCenterY,
            };
            sceneItems.setPointerCapture(event.pointerId);
        });

        sceneItems.addEventListener('pointermove', (event) => {
            if (!state.activeDrag || state.activeDrag.pointerId !== event.pointerId) return;
            const bounds = sceneStage.getBoundingClientRect();
            state.activeDrag.item.x = clamp((event.clientX - state.activeDrag.offsetX - bounds.left) / bounds.width * 100, 4, 96);
            state.activeDrag.item.y = clamp((event.clientY - state.activeDrag.offsetY - bounds.top) / bounds.height * 100, 5, 95);
            applyItemPosition(state.activeDrag.button, state.activeDrag.item);
        });

        function stopDragging(event) {
            if (!state.activeDrag || state.activeDrag.pointerId !== event.pointerId) return;
            if (sceneItems.hasPointerCapture(event.pointerId)) sceneItems.releasePointerCapture(event.pointerId);
            state.activeDrag = null;
        }
        sceneItems.addEventListener('pointerup', stopDragging);
        sceneItems.addEventListener('pointercancel', stopDragging);

        sceneItems.addEventListener('click', (event) => {
            const button = event.target.closest('.placed-item');
            if (!button) return;
            state.selectedItemId = button.dataset.itemId;
            sceneItems.querySelectorAll('.placed-item').forEach((placed) => {
                const selected = placed.dataset.itemId === state.selectedItemId;
                placed.classList.toggle('is-selected', selected);
                placed.setAttribute('aria-pressed', String(selected));
            });
            updateSelectedItemControls();
        });

        sceneItems.addEventListener('keydown', (event) => {
            const button = event.target.closest('.placed-item');
            if (!button) return;
            const item = state.items.find((candidate) => candidate.instanceId === button.dataset.itemId);
            if (!item) return;
            const step = event.shiftKey ? 5 : 1.5;
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
                event.preventDefault();
                if (event.key === 'ArrowLeft') item.x = clamp(item.x - step, 4, 96);
                if (event.key === 'ArrowRight') item.x = clamp(item.x + step, 4, 96);
                if (event.key === 'ArrowUp') item.y = clamp(item.y - step, 5, 95);
                if (event.key === 'ArrowDown') item.y = clamp(item.y + step, 5, 95);
                applyItemPosition(button, item);
            } else if (event.key === 'Delete' || event.key === 'Backspace') {
                event.preventDefault();
                state.selectedItemId = item.instanceId;
                deleteSelectedItem();
            }
        });

        sizeControl.addEventListener('input', () => {
            const selected = state.items.find((item) => item.instanceId === state.selectedItemId);
            if (!selected) return;
            selected.size = Number(sizeControl.value);
            sizeValue.textContent = `${selected.size}%`;
            const button = sceneItems.querySelector(`[data-item-id="${selected.instanceId}"]`);
            if (button) applyItemPosition(button, selected);
        });
        deleteItemButton.addEventListener('click', deleteSelectedItem);

        chooseCategory('backgrounds');
        renderSceneItems();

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

            try {
                const image = await composeScene(state.backgroundId, state.items);
                const savedItems = state.items.map(({ instanceId, ...item }) => ({ ...item }));
                const entry = createEntry(text, image, dreamDate.value, state.backgroundId, savedItems);
                await setCurrentEntry(entry);
                window.location.href = `result.html?id=${encodeURIComponent(entry.id)}`;
            } catch (error) {
                errorMessage.textContent = error.message || '絵をまとめられませんでした。もう一度お試しください。';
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
        const saveButton = document.getElementById('saveButton');
        const downloadButton = document.getElementById('downloadButton');
        const savedMessage = document.getElementById('savedMessage');
        let currentEntry = null;
        let isSaved = false;

        function renderEntry(entry) {
            currentEntry = entry;
            document.getElementById('resultImage').src = entry.image;
            document.getElementById('resultDate').textContent = `夢を見た日：${formatDreamDate(entry)}`;
            document.getElementById('resultDream').textContent = `「${entry.dreamText}」`;
            const extension = /^data:image\/svg\+xml/i.test(entry.image) ? 'svg' : (/^data:image\/png/i.test(entry.image) ? 'png' : 'jpg');
            downloadButton.href = entry.image;
            downloadButton.download = `ゆめの栞-${entry.dreamDate || 'dream'}.${extension}`;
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

        loadEntry();
    }

    function createArchiveCard(entry) {
        const card = document.createElement('article');
        card.className = 'archive-card';

        const image = document.createElement('img');
        image.src = entry.image;
        image.alt = '夢の絵';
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
