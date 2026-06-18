document.addEventListener('DOMContentLoaded', function () {
    'use strict';

    /* ===== フードデータベース（100gあたりのカロリーと特徴） ===== */
    const FOODS = [
        { id: 'dry_adult',   name: 'ドライフード（総合栄養食）', kcalPer100g: 380, tags: ['balanced'] },
        { id: 'dry_diet',    name: 'ドライフード（減量用）',     kcalPer100g: 320, tags: ['balanced', 'lowcal'] },
        { id: 'wet_pate',    name: 'ウェットフード（パテ）',     kcalPer100g: 90,  tags: ['balanced', 'hydration'] },
        { id: 'wet_soup',    name: 'ウェットフード（スープ）',   kcalPer100g: 50,  tags: ['hydration', 'snack'] },
        { id: 'churu',       name: 'おやつ（液状タイプ）',       kcalPer100g: 100, tags: ['snack'] },
        { id: 'treat_dry',   name: 'おやつ（カリカリ系）',       kcalPer100g: 350, tags: ['snack'] },
        { id: 'chicken',     name: '鶏ささみ（茹で）',           kcalPer100g: 115, tags: ['protein'] },
        { id: 'fish',        name: '白身魚（茹で）',             kcalPer100g: 100, tags: ['protein'] },
        { id: 'katsuobushi',name: 'かつおぶし',                 kcalPer100g: 350, tags: ['snack', 'protein'] }
    ];

    /* ===== 栄養豆知識 ===== */
    const NUTRITION_TIPS = {
        general: [
            '猫は完全な肉食動物。良質な動物性タンパク質が健康の基本です。',
            '猫は喉の渇きを感じにくいため、ウェットフードや新鮮な水で水分補給を意識しましょう。',
            'タウリンは猫に必須のアミノ酸。不足すると心臓や目に影響します。総合栄養食で補えます。'
        ],
        snack: [
            'おやつは1日の総カロリーの10%以内が目安。あげすぎは肥満や栄養バランスの崩れの原因に。',
            '人間の食べ物（玉ねぎ・ネギ・チョコ・ぶどう等）は中毒の危険があるので絶対に与えないで。'
        ],
        hydration: [
            'ウェットフードは水分が約70〜80%。泌尿器のトラブル予防に役立ちます。'
        ],
        protein: [
            '手作りの肉や魚は味付けなし・加熱が基本。ただし総合栄養食ではないので主食にはしないで。',
            '生の魚を多量に与えるとビタミンB1欠乏のリスク。加熱して少量にとどめましょう。'
        ],
        lowcal: [
            '減量は急がず、現体重を維持しつつ月1〜2%減を目標に。急激なダイエットは脂肪肝の危険があります。'
        ]
    };

    /* ===== 要素取得 ===== */
    const $ = (id) => document.getElementById(id);
    const catWeight = $('catWeight');
    const catAge = $('catAge');
    const catActivity = $('catActivity');
    const catName = $('catName');
    const derValue = $('derValue');
    const foodSelect = $('foodSelect');
    const foodAmount = $('foodAmount');
    const addMealBtn = $('addMealBtn');
    const mealList = $('mealList');
    const resultCard = $('resultCard');
    const totalCaloriesEl = $('totalCalories');
    const targetCaloriesEl = $('targetCalories');
    const progressBar = $('progressBar');
    const progressLabel = $('progressLabel');
    const adviceBox = $('adviceBox');
    const nutritionTips = $('nutritionTips');
    const photoInput = $('photoInput');
    const photoPreview = $('photoPreview');
    const photoPlaceholder = $('photoPlaceholder');
    const resetDayBtn = $('resetDayBtn');

    let meals = loadMeals();

    /* ===== 初期化 ===== */
    FOODS.forEach((f) => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = `${f.name}（${f.kcalPer100g} kcal/100g）`;
        foodSelect.appendChild(opt);
    });

    /* ===== カロリー計算（RER / DER） ===== */
    function calcDER() {
        const w = parseFloat(catWeight.value) || 0;
        if (w <= 0) return 0;
        // RER = 70 × 体重^0.75
        const rer = 70 * Math.pow(w, 0.75);
        let factor = parseFloat(catActivity.value) || 1.2;
        // 年齢ステージによる補正
        if (catAge.value === 'kitten') factor = Math.max(factor, 2.5);
        else if (catAge.value === 'senior') factor = Math.min(factor, 1.1);
        return Math.round(rer * factor);
    }

    function updateDER() {
        const der = calcDER();
        derValue.textContent = der > 0 ? `${der} kcal` : '— kcal';
        renderResult();
    }

    /* ===== 食事追加 ===== */
    function getFood(id) {
        return FOODS.find((f) => f.id === id);
    }

    function mealKcal(meal) {
        const food = getFood(meal.foodId);
        if (!food) return 0;
        return Math.round((food.kcalPer100g * meal.grams) / 100);
    }

    addMealBtn.addEventListener('click', function () {
        const grams = parseInt(foodAmount.value, 10);
        if (!grams || grams <= 0) {
            alert('量を正しく入力してください。');
            return;
        }
        meals.push({ foodId: foodSelect.value, grams: grams, ts: Date.now() });
        saveMeals();
        renderMeals();
        renderResult();
    });

    function renderMeals() {
        mealList.innerHTML = '';
        meals.forEach((meal, index) => {
            const food = getFood(meal.foodId);
            if (!food) return;
            const li = document.createElement('li');
            const label = document.createElement('span');
            label.textContent = `${food.name} ・ ${meal.grams}g`;
            const cal = document.createElement('span');
            cal.className = 'meal-cal';
            cal.textContent = `${mealKcal(meal)} kcal`;
            const del = document.createElement('button');
            del.className = 'del-btn';
            del.textContent = '✕';
            del.setAttribute('aria-label', '削除');
            del.addEventListener('click', function () {
                meals.splice(index, 1);
                saveMeals();
                renderMeals();
                renderResult();
            });
            const right = document.createElement('span');
            right.style.display = 'flex';
            right.style.alignItems = 'center';
            right.style.gap = '10px';
            right.appendChild(cal);
            right.appendChild(del);
            li.appendChild(label);
            li.appendChild(right);
            mealList.appendChild(li);
        });
    }

    /* ===== 結果とアドバイス ===== */
    function renderResult() {
        const der = calcDER();
        const total = meals.reduce((sum, m) => sum + mealKcal(m), 0);

        if (meals.length === 0 || der <= 0) {
            resultCard.hidden = true;
            return;
        }
        resultCard.hidden = false;

        totalCaloriesEl.textContent = `${total} kcal`;
        targetCaloriesEl.textContent = `${der} kcal`;

        const ratio = total / der;
        const pct = Math.min(ratio * 100, 100);
        progressBar.style.width = pct + '%';

        const name = catName.value.trim() || 'この子';
        let barColor, level, adviceTitle, adviceText;

        if (ratio < 0.85) {
            barColor = '#f0c14b';
            level = 'warn';
            adviceTitle = 'まだ少し足りないかも';
            adviceText = `${name}の今日の摂取は推奨カロリーの${Math.round(ratio * 100)}%です。あと約${der - total} kcal。食事を分けて与えると満足感が続きやすいですよ。`;
        } else if (ratio <= 1.1) {
            barColor = 'var(--accent)';
            level = 'ok';
            adviceTitle = '理想的なバランスです！';
            adviceText = `${name}の摂取カロリーは推奨範囲内（${Math.round(ratio * 100)}%）。この調子で水分補給も忘れずに。`;
        } else if (ratio <= 1.3) {
            barColor = '#e8a13a';
            level = 'warn';
            adviceTitle = '少し食べすぎ気味';
            adviceText = `推奨より${total - der} kcal多めです（${Math.round(ratio * 100)}%）。おやつの量を見直すと良いでしょう。`;
        } else {
            barColor = 'var(--danger)';
            level = 'danger';
            adviceTitle = 'カロリーオーバーです';
            adviceText = `推奨の${Math.round(ratio * 100)}%。${total - der} kcalオーバーしています。肥満は糖尿病や関節疾患のリスクに。1日の量を調整しましょう。`;
        }

        progressBar.style.background = barColor;
        progressLabel.textContent = `達成率 ${Math.round(ratio * 100)}%`;
        adviceBox.className = 'advice-box ' + (level === 'ok' ? '' : level);
        adviceBox.innerHTML = `<strong>${adviceTitle}</strong>${adviceText}`;

        renderTips();
    }

    function renderTips() {
        // 食べたフードのタグに応じた豆知識を集める
        const tags = new Set(['general']);
        meals.forEach((m) => {
            const food = getFood(m.foodId);
            if (food) food.tags.forEach((t) => tags.add(t));
        });
        if (catActivity.value === '1.0') tags.add('lowcal');

        const tips = [];
        tags.forEach((tag) => {
            if (NUTRITION_TIPS[tag]) {
                NUTRITION_TIPS[tag].forEach((t) => tips.push(t));
            }
        });

        // ランダムに最大4件
        const picked = shuffle(tips).slice(0, 4);
        nutritionTips.innerHTML = '';
        picked.forEach((t) => {
            const li = document.createElement('li');
            li.textContent = t;
            nutritionTips.appendChild(li);
        });
    }

    function shuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    /* ===== 写真プレビュー ===== */
    photoInput.addEventListener('change', function () {
        const file = photoInput.files && photoInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function (e) {
            photoPreview.src = e.target.result;
            photoPreview.hidden = false;
            photoPlaceholder.hidden = true;
        };
        reader.readAsDataURL(file);
    });

    /* ===== リセット ===== */
    resetDayBtn.addEventListener('click', function () {
        if (!confirm('今日の食事記録をすべて削除しますか？')) return;
        meals = [];
        saveMeals();
        renderMeals();
        renderResult();
    });

    /* ===== 永続化（端末ローカル保存） ===== */
    function saveMeals() {
        try {
            localStorage.setItem('nyanlog_meals', JSON.stringify(meals));
            localStorage.setItem('nyanlog_profile', JSON.stringify({
                name: catName.value,
                weight: catWeight.value,
                age: catAge.value,
                activity: catActivity.value
            }));
        } catch (e) { /* localStorage 不可環境は無視 */ }
    }

    function loadMeals() {
        try {
            const raw = localStorage.getItem('nyanlog_meals');
            return raw ? JSON.parse(raw) : [];
        } catch (e) { return []; }
    }

    function loadProfile() {
        try {
            const raw = localStorage.getItem('nyanlog_profile');
            if (!raw) return;
            const p = JSON.parse(raw);
            if (p.name) catName.value = p.name;
            if (p.weight) catWeight.value = p.weight;
            if (p.age) catAge.value = p.age;
            if (p.activity) catActivity.value = p.activity;
        } catch (e) { /* 無視 */ }
    }

    /* ===== イベント ===== */
    [catWeight, catAge, catActivity].forEach((el) => el.addEventListener('input', updateDER));
    catName.addEventListener('input', function () { saveMeals(); renderResult(); });

    /* ===== 起動 ===== */
    loadProfile();
    updateDER();
    renderMeals();
    renderResult();
});
