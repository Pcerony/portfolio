const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');
const root = path.resolve(__dirname, '..');

test('current Myriorama and portrait Memories screens replace early screenshots', () => {
    const {window, document} = setup('#works-student');
    const memories = document.querySelector('[data-practice-project="moving-memories"]');
    assert.ok(memories.querySelectorAll('.phone-gallery img').length >= 7);
    for (const image of memories.querySelectorAll('.phone-gallery img')) {
        assert.match(image.getAttribute('src'), /memories-[a-z]+-en\.jpg$/);
    }
    assert.ok(memories.querySelector('img[src="./images/practice/memories-system.jpg"]'));
    assert.equal(memories.querySelectorAll('img[src*="moving-memories-board"]').length, 0);
    const montage = document.querySelector('[data-practice-project="montage"]');
    assert.ok(montage.querySelector('img[src="./images/practice/myriorama-analysis-ja.jpg"]'));
    assert.equal(document.querySelectorAll('img[src*="montage-review.png"], img[src*="montage-story.png"]').length, 0);
    for (const locale of ['en', 'zh', 'ja']) {
        assert.match(window.translations[locale].practice_montage_title, /Myriorama/);
    }
    const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
    assert.match(css, /\.project-media \.phone-gallery \.work-image\s*\{[^}]*aspect-ratio:\s*390\s*\/\s*844/);
    window.close();
});

test('image letterboxing follows dark and light themes without cropping originals', () => {
    const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
    assert.match(css, /:root\s*\{[^}]*--project-image-bg:\s*#000000;/);
    assert.match(css, /body\.light-mode\s*\{[^}]*--project-image-bg:\s*#ffffff;/);
    assert.match(css, /\.cover-media > img\s*\{[^}]*aspect-ratio:\s*16 \/ 9;[^}]*background:\s*var\(--project-image-bg\)/);
    assert.match(css, /\.work-tile\s*\{[^}]*overflow:\s*visible/);
    assert.match(css, /\.work-tile-frame\s*\{[^}]*aspect-ratio:\s*1[^}]*overflow:\s*hidden/);
    assert.match(css, /\.work-badge\s*\{[^}]*background:\s*transparent;[^}]*rotate\(10deg\)/);
    assert.match(css, /\.work-badge img\s*\{[^}]*object-fit:\s*contain;[^}]*drop-shadow/);
    assert.match(css, /\.project-media \.work-image\s*\{[^}]*background:\s*var\(--project-image-bg\)/);
    assert.match(css, /\.project-media \.work-image img\s*\{[^}]*object-fit:\s*contain/);
});

test('wall switches from three columns to two below 560px and scales badges at 768px', () => {
    const {window} = new JSDOM('<style></style>');
    const style = window.document.querySelector('style');
    style.textContent = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
    const rules = [...style.sheet.cssRules];
    const rule = (list, selector) => [...list].find(r => r.selectorText?.split(/,\s*/).includes(selector)).style;
    const desktop = rule(rules, '.portfolio-wall-grid');
    assert.equal(desktop.getPropertyValue('grid-template-columns'), 'repeat(3, minmax(0, 1fr))');
    assert.equal(desktop.gap, '1.25rem');
    assert.equal(desktop.getPropertyValue('padding-top'), '0.75rem');
    assert.equal(desktop.getPropertyValue('padding-right'), '');
    const phone = rule(rules.find(r => r.conditionText === '(width < 560px)').cssRules, '.portfolio-wall-grid');
    assert.equal(phone.getPropertyValue('grid-template-columns'), 'repeat(2, minmax(0, 1fr))');
    assert.equal(phone.gap, '1rem');
    const small = rules.filter(r => r.conditionText === '(max-width: 768px)').flatMap(r => [...r.cssRules]);
    for (const [list, offset, width, height] of [[rules, '-12px', '48px', '32px'], [small, '-9px', '42px', '28px']]) {
        const badge = rule(list, '.work-badge');
        assert.equal(rule(list, '#research-cover .cover-badge'), badge);
        assert.equal(badge.top, offset);
        assert.equal(badge.right, offset);
        const wide = rule(list, '.work-badge--wide img');
        assert.equal(wide.width, width);
        assert.equal(wide.height, height);
    }
    window.close();
});

function setup(hash = '', {full = false, reduced = false, canvasContext = null} = {}) {
    const dom = new JSDOM(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), {
        url: 'https://portfolio.test/' + hash, runScripts: 'outside-only'
    });
    const {window} = dom;
    const original = new Map([...window.document.querySelectorAll('.portfolio-band')].map(
        panel => [panel.id, [...panel.querySelectorAll('.work-item')]]));
    const scrolls = [];
    const destinations = [];
    window.scrollTo = (...args) => scrolls.push(args);
    window.HTMLElement.prototype.scrollIntoView = function () { destinations.push(this.id); };
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () {
        this.open = false;
        this.dispatchEvent(new window.Event('close'));
    };
    window.eval(fs.readFileSync(path.join(root, 'portfolio-translations.js'), 'utf8') +
        '\nwindow.translations = portfolioTranslations;');
    const script = path.join(root, 'portfolio-gallery.js');
    assert.ok(fs.existsSync(script), 'Gallery controller exists');
    window.eval(fs.readFileSync(script, 'utf8'));
    if (full) {
        window.HTMLCanvasElement.prototype.getContext = () => canvasContext;
        window.requestAnimationFrame = () => 1;
        window.fetch = async () => ({json: async () => ({posts: []})});
        window.matchMedia = () => ({matches: reduced});
        window.eval(fs.readFileSync(path.join(root, 'script.js'), 'utf8'));
    }
    window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
    return {window, document: window.document, scrolls, destinations, original};
}

function assertSelection(document, slug, original) {
    const panel = document.getElementById('works-' + slug.split('-')[0]);
    assert.deepEqual([...document.querySelectorAll('#detail-pages .portfolio-band:not([hidden])')], [panel]);
    assert.equal(document.getElementById('home-page').hidden, true);
    assert.equal(document.getElementById('detail-pages').hidden, false);
    const grid = panel.querySelector('.portfolio-grid');
    const selected = document.getElementById('work-' + slug);
    assert.deepEqual([...document.querySelectorAll('.work-item--featured')], [selected]);
    assert.equal(grid.firstElementChild, selected.closest('.work-item-spacer') || selected);
    const label = grid.children[1];
    assert.ok(label.matches('p.related-works-label[data-i18n="related_works_label"]:not([hidden])'));
    assert.equal(grid.querySelectorAll('.related-works-label').length, 1);
    assert.deepEqual([...grid.querySelectorAll('.work-item')], [selected, ...original.filter(item => item !== selected)]);
    return label;
}

test('all 20 tiles feature their work before the remaining category in original order', () => {
    const {window, document} = setup();
    assert.equal(document.querySelectorAll('.portfolio-band:not([hidden])').length, 0);
    assert.equal(document.querySelectorAll('#portfolio .category-cover').length, 0);
    const tiles = document.querySelectorAll('#portfolio .portfolio-wall-grid > .work-tile');
    assert.equal(tiles.length, 20);
    assert.equal(document.querySelectorAll('#research-cover .cover-media > img').length, 1);
    assert.equal(document.querySelectorAll('#research p').length, 1);
    for (const tile of tiles) {
        const panel = document.getElementById('works-' + tile.dataset.category);
        const original = [...panel.querySelectorAll('.work-item')];
        tile.click();
        assert.equal(window.location.hash, tile.hash);
        const label = assertSelection(document, tile.id.slice(5), original);
        assert.equal(label.textContent, 'More in this category');
        document.getElementById('detail-back').click();
        assert.equal(window.location.hash, '#portfolio');
        assert.equal(document.activeElement, tile);
        assert.equal(document.getElementById('home-page').hidden, false);
        assert.equal(document.getElementById('detail-pages').hidden, true);
        assert.deepEqual([...panel.querySelectorAll('.work-item')], original);
    }
    window.close();
});

test('research and category hash links open only the requested detail page', () => {
    const {window, document} = setup('#works-lab');
    assert.equal(document.getElementById('works-lab').hidden, false);
    document.getElementById('detail-back').click();
    document.getElementById('research-cover').click();
    assert.equal(document.getElementById('research-detail').hidden, false);
    assert.ok(document.querySelector('#research-detail [data-i18n="research_main_desc"]'));
    assert.equal(document.getElementById('works-lab').hidden, true);
    window.location.hash = '#works-aws';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    assert.equal(document.getElementById('works-aws').hidden, false);
    window.close();
});

test('AWS second layer directly shows both projects and descriptions', () => {
    const {window, document} = setup('#works-aws');
    assert.equal(document.querySelectorAll('#works-aws .aws-project').length, 2);
    assert.ok(document.querySelector('#works-aws [data-i18n="aws_shirt_desc"]'));
    assert.ok(document.querySelector('#works-aws [data-i18n="aws_bag_desc"]'));
    assert.equal(document.getElementById('project-dialog'), null);
    window.close();
});

test('lab has shared image tracks for shirts, both maps, development and operations', () => {
    const {window, document} = setup('#works-lab');
    assert.equal(document.querySelectorAll('#works-lab .work-item').length, 5);
    assert.equal(document.querySelectorAll('#works-lab .work-images-scroll').length, 5);
    assert.equal(document.querySelector('#tile-lab-web .work-tile-frame > img').getAttribute('src'), './images/lab/cover.jpg');
    assert.ok(document.querySelector('#works-lab [data-i18n="lab_ops_flow"]'));
    window.close();
});

test('museum pairs Insect Concert with the original Amino AR prototype', () => {
    const {window, document} = setup('#works-museum');
    const items = document.querySelectorAll('#works-museum .work-item');
    assert.equal(items.length, 2);
    assert.equal(items[0].dataset.museumProject, 'insect-concert');
    assert.deepEqual([...items[0].querySelectorAll('.work-images-scroll img')].map(img => img.getAttribute('src')),
        ['./images/museum/mushi-free.jpg', './images/museum/mushi-guide.jpg']);
    assert.equal(items[1].dataset.practiceProject, 'amino-ar');
    assert.deepEqual([...items[1].querySelectorAll('img')].map(img => img.getAttribute('src')),
        ['./images/practice/amino-home.jpg', './images/practice/amino-atlas.jpg']);
    const prototype = items[1].querySelector('a[data-i18n="practice_prototype_link"]');
    assert.equal(prototype.href, 'https://pcerony.github.io/amino-acid-ar-teaching-tool/');
    assert.equal(prototype.textContent, 'Open Prototype');
    window.close();
});

test('student works keep both MUSH projects adjacent and end with the archive', () => {
    const {window, document} = setup('#works-student');
    const projects = [...document.querySelectorAll('#works-student .work-item')].map(
        item => item.dataset.practiceProject || item.querySelector('h3').dataset.i18n);
    assert.deepEqual(projects, ['work_1_title', 'work_2_title', 'dredger', 'work_3_title',
        'montage', 'moving-memories', 'business-card', 'cup', 'solar', 'braille', 'work_4_title']);
    for (const id of ['montage', 'moving-memories', 'business-card', 'dredger']) {
        assert.ok(document.querySelector(`[data-practice-project="${id}"] img`));
    }
    assert.ok(document.querySelector('[data-lab-project="operations"] img[src="./images/taki/page-07.jpg"]'));
    for (const n of ['01', '02', '03', '09', '11']) {
        const src = './images/other/' + n + '.png';
        assert.equal(document.querySelectorAll('#works-student img[src="' + src + '"]').length, 1);
        assert.equal(document.querySelectorAll('#works-museum img[src="' + src + '"]').length, 0);
    }
    assert.equal(document.querySelectorAll('#works-student .work-images-grid-scroll img').length, 13);
    for (const subtitle of document.querySelectorAll('#works-student [data-i18n="practice_model_sub"]')) {
        assert.equal(subtitle.textContent, 'PHYSICAL PROTOTYPE / DESIGN VALIDATION');
    }
    assert.equal(document.querySelector('#profile-identity h2').textContent, '王平成');
    window.close();
});

test('AWS shirt separates front and side, bag uses only the selected variation', () => {
    const {window, document} = setup('#works-aws');
    assert.equal(document.querySelectorAll('[data-aws-project="shirt"] .work-images-scroll img').length, 2);
    assert.equal(document.querySelectorAll('[data-aws-project="bag"] img').length, 1);
    assert.equal(document.querySelector('[data-aws-project="bag"] img').getAttribute('src'), './images/aws/bag-main.jpg');
    window.close();
});

test('concept projects retain their original scrolling layout, not gallery tiles', () => {
    const {window, document} = setup('#works-student');
    assert.equal(document.querySelectorAll('#works-student .project-tile').length, 0);
    const tracks = document.querySelectorAll('#works-student .work-item:not(.project-media) .work-images-scroll');
    assert.equal(tracks.length, 3);
    for (const [i, track] of [...tracks].entries()) {
        assert.deepEqual([...track.querySelectorAll('img')].map(img => img.getAttribute('src')),
            ['01', '02', '03'].map(n => `./images/work${i + 1}/${n}.png`));
    }
    window.close();
});

test('direct work hashes and category hashes preserve the default order', () => {
    const {window, document, original: defaults} = setup('#work-student-braille');
    for (const category of ['student', 'lab', 'museum', 'aws']) {
        const panel = document.getElementById('works-' + category);
        const original = defaults.get(panel.id);
        const slug = category === 'student' ? 'student-braille' : original.at(-1).id.slice(5);
        if (category !== 'student') {
            window.location.hash = '#work-' + slug;
            window.dispatchEvent(new window.HashChangeEvent('hashchange'));
        }
        assertSelection(document, slug, original);
        window.location.hash = '#' + panel.id;
        window.dispatchEvent(new window.HashChangeEvent('hashchange'));
        assert.deepEqual([...document.querySelectorAll('.portfolio-band:not([hidden])')], [panel]);
        assert.deepEqual([...panel.querySelectorAll('.work-item')], original);
        assert.equal(document.querySelector('.portfolio-grid .related-works-label, .work-item--featured'), null);
    }
    document.getElementById('detail-back').click();
    document.getElementById('tile-museum-insect').click();
    const relatedLabel = document.querySelector('#works-museum .related-works-label');
    assert.equal(relatedLabel.hidden, false);
    document.getElementById('detail-back').click();
    window.location.hash = '#works-museum';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    assert.equal(relatedLabel.hidden, true);
    assert.equal(document.querySelector('.related-works-label'), relatedLabel);
    assert.equal(relatedLabel.closest('.portfolio-grid'), null);
    window.close();
});

test('wall badges sit outside image frames and research keeps its botanical badge', () => {
    const {window, document} = setup();
    assert.equal(document.querySelectorAll('.work-tile > .work-badge[aria-hidden="true"] > img[alt=""]').length, 9);
    assert.equal(document.querySelectorAll('.work-tile-frame .work-badge').length, 0);
    assert.equal(document.querySelectorAll('[data-category="student"] .work-badge').length, 0);
    assert.equal(document.querySelectorAll('[data-category="aws"] .work-badge--wide').length, 2);
    assert.ok(document.querySelector('#research-cover .cover-badge img[src="./images/badges/botanical.svg"]'));
    assert.ok(document.querySelector('#research-cover [data-i18n="research_open"]'));
    assert.ok(document.querySelector('#works-student a[href="viewer.html"]'));
    assert.equal(document.querySelector('#works-museum a[href="viewer.html"]'), null);
    window.close();
});

test('all four legacy hashes open only Student Works', () => {
    for (const hash of ['#works-everyday', '#works-concept', '#works-koto', '#works-mono']) {
        const {window, document} = setup(hash);
        const visible = document.querySelectorAll('#detail-pages .portfolio-band:not([hidden])');
        assert.deepEqual([...visible].map(panel => panel.id), ['works-student']);
        assert.equal(document.querySelector('.portfolio-grid .related-works-label, .work-item--featured'), null);
        assert.equal(visible[0].querySelector('.work-item').id, 'work-student-ovo');
        window.close();
    }
});

test('only a return to the originating list restores its focus and scroll', () => {
    const {window, document, scrolls, destinations} = setup('#portfolio');
    const tile = document.getElementById('tile-student-braille');
    window.scrollY = 412;
    tile.click();
    document.getElementById('detail-back').click();
    assert.equal(document.activeElement, tile);
    assert.deepEqual(scrolls.at(-1), [0, 412]);

    tile.click();
    window.location.hash = '#activities';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    assert.equal(document.getElementById('home-page').hidden, false);
    assert.notEqual(document.activeElement, tile);
    assert.equal(destinations.at(-1), 'activities');
    assert.deepEqual(scrolls.at(-1), [0, 0]);
    window.location.hash = '#portfolio';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    assert.equal(destinations.at(-1), 'portfolio');
    assert.notEqual(document.activeElement, tile);
    window.close();
});

test('browser Back and Forward retain the originating tile and list position', async () => {
    const {window, document, scrolls} = setup('#portfolio');
    const tile = document.getElementById('tile-student-braille');
    const traverse = direction => new Promise(resolve => {
        window.addEventListener('popstate', resolve, {once: true});
        window.history[direction]();
    });
    window.scrollY = 777;
    tile.click();
    await traverse('back');
    assert.equal(document.activeElement, tile);
    assert.deepEqual(scrolls.at(-1), [0, 777]);
    await traverse('forward');
    assert.equal(document.activeElement.id, 'works-student');
    assert.equal(document.querySelector('#works-student .work-item').id, 'work-student-braille');
    await traverse('back');
    assert.equal(document.activeElement, tile);
    assert.deepEqual(scrolls.at(-1), [0, 777]);
    window.close();
});

test('QR dialog closes with Escape and restores trigger focus', () => {
    const {window, document} = setup('', {full: true, reduced: true});
    const trigger = document.querySelector('.social-modal-trigger');
    const dialog = document.getElementById('qr-modal');
    trigger.click();
    assert.equal(dialog.open, true);
    assert.equal(document.activeElement.id, 'qr-close');
    assert.equal(dialog.getAttribute('aria-labelledby'), 'qr-title');
    assert.ok(document.getElementById('qr-title').textContent.includes('WeChat'));
    document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', {
        key: 'Escape', bubbles: true, cancelable: true
    }));
    assert.equal(dialog.open, false);
    assert.equal(document.activeElement, trigger);
    window.close();
});

test('missing canvas context and IntersectionObserver do not block content or controls', () => {
    const {window, document} = setup('', {full: true});
    assert.ok(document.querySelector('#about .reveal.visible'));
    assert.ok(document.querySelector('#activities .reveal.visible'));
    assert.ok(document.querySelector('#hobbies .reveal-item.visible'));
    const bodyWasLight = document.body.classList.contains('light-mode');
    document.getElementById('theme-toggle').click();
    assert.notEqual(document.body.classList.contains('light-mode'), bodyWasLight);
    window.close();
});

test('rapid language switches replace the pending translation without flashing an earlier choice', () => {
    const {window, document} = setup('', {full: true});
    const pending = new Map();
    let next = 0;
    window.setTimeout = callback => {
        pending.set(++next, callback);
        return next;
    };
    window.clearTimeout = id => pending.delete(id);
    document.querySelector('[data-lang="zh"]').click();
    document.querySelector('[data-lang="en"]').click();
    assert.equal(pending.size, 1);
    for (const callback of pending.values()) callback();
    assert.equal(document.documentElement.lang, 'en');
    assert.equal(document.querySelector('#activities-title').textContent, 'Ongoing Activities');
    assert.equal(document.querySelectorAll('.translation-fading').length, 0);
    assert.equal(document.querySelector('[data-lang="en"]').getAttribute('aria-pressed'), 'true');
    window.close();
});

test('canvas skips the contact wave behind a detail view', () => {
    for (const [hash, expected] of [['', 160], ['#works-student', 80]]) {
        let strokes = 0;
        const canvasContext = new Proxy({}, {
            get: (_, key) => key === 'stroke' ? () => { strokes++; } : () => {}
        });
        const {window} = setup(hash, {full: true, canvasContext});
        assert.equal(strokes, expected);
        window.close();
    }
});

function setBrowserLanguages(window, languages, language = languages?.[0]) {
    Object.defineProperties(window.navigator, {
        languages: {value: languages},
        language: {value: language}
    });
}

function loadViewer(languages, language) {
    const errors = [];
    const console = new VirtualConsole();
    console.on('jsdomError', error => errors.push(error));
    const {window} = new JSDOM(fs.readFileSync(path.join(root, 'viewer.html'), 'utf8'), {
        url: 'https://portfolio.test/viewer.html', runScripts: 'outside-only', virtualConsole: console
    });
    setBrowserLanguages(window, languages, language);
    window.HTMLCanvasElement.prototype.getContext = () => ({});
    window.pdfjsLib = {GlobalWorkerOptions: {}, getDocument: () => ({promise: new Promise(() => {})})};
    window.eval(window.document.querySelector('script:not([src])').textContent);
    window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
    return {window, errors};
}

test('PDF viewer ignores keyboard navigation while PDF.js is loading', () => {
    const {window, errors} = loadViewer(['en-US']);
    for (const key of ['ArrowRight', 'ArrowLeft', ' ']) {
        window.document.body.dispatchEvent(new window.KeyboardEvent('keydown', {key, bubbles: true}));
    }
    assert.deepEqual(errors, []);
    assert.equal(window.document.getElementById('page-num').textContent, '');
    window.close();
});

function loadPortfolio(width, languages, language) {
    const errors = [];
    const console = new VirtualConsole();
    console.on('jsdomError', error => errors.push(error));
    const dom = new JSDOM(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), {
        url: 'https://portfolio.test/#portfolio', runScripts: 'outside-only',
        virtualConsole: console
    });
    const {window} = dom;
    setBrowserLanguages(window, languages, language);
    window.innerWidth = width;
    window.scrollTo = () => {};
    window.setTimeout = callback => { callback(); return 1; };
    window.requestAnimationFrame = () => 1;
    window.IntersectionObserver = class { observe() {} };
    window.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, {
        get: () => () => {}, set: () => true
    });
    window.fetch = async () => ({json: async () => ({posts: []})});
    Object.defineProperty(window.HTMLElement.prototype, 'scrollWidth', {
        get() { return this.closest('.portfolio-band')?.hidden ? 0 : 2400; }
    });
    Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', {
        get() { return this.closest('.portfolio-band')?.hidden ? 0 : 800; }
    });
    Object.defineProperty(window.HTMLElement.prototype, 'offsetHeight', {get() { return 400; }});
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.eval(['portfolio-translations.js', 'portfolio-gallery.js', 'script.js']
        .map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n'));
    return {window, errors};
}

test('portfolio and PDF viewer detect the first supported browser language', () => {
    const labels = {
        zh: ['同分类其他作品', '返回主页'],
        ja: ['同じカテゴリーの他の作品', 'ホームに戻る'],
        en: ['More in this category', 'Back to Home']
    };
    for (const [languages, expected, language] of [
        [['zh-CN', 'en'], 'zh'], [['zh-Hant'], 'zh'], [['ja-JP'], 'ja'],
        [['en-US'], 'en'], [['fr-FR'], 'en'], [['fr', 'ja', 'zh'], 'ja'],
        [[], 'zh', 'zh-TW'], [undefined, 'ja', 'ja-JP']
    ]) {
        const {window, errors} = loadPortfolio(1280, languages, language);
        const {document} = window;
        document.dispatchEvent(new window.Event('DOMContentLoaded'));
        assert.deepEqual(errors, []);
        assert.equal(document.documentElement.lang, expected);
        assert.equal(document.querySelector('.related-works-label').textContent, labels[expected][0]);
        for (const n of [1, 2, 3]) {
            const role = document.querySelector(`[data-i18n="exp_${n}_role"]`);
            assert.equal(role.querySelectorAll('br').length, 1);
        }
        window.close();

        const viewer = loadViewer(languages, language);
        assert.deepEqual(viewer.errors, []);
        assert.equal(viewer.window.document.documentElement.lang, expected);
        assert.equal(viewer.window.document.getElementById('back-text').textContent, labels[expected][1]);
        viewer.window.close();
    }
});

for (const width of [1280, 390]) {
test(`gallery integrates with language and scrolling at ${width}px`, () => {
    const {window, errors} = loadPortfolio(width, ['ja-JP']);
    const wrapped = window.document.getElementById('work-aws-shirt');
    const spacer = window.document.createElement('div');
    spacer.className = 'work-item-spacer';
    wrapped.before(spacer);
    spacer.append(wrapped);
    window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
    assert.deepEqual(errors, []);
    function assertPinnedCount(count) {
        assert.equal(window.document.querySelectorAll('.work-item-spacer').length, count);
        assert.equal(window.document.querySelectorAll('.hijack-track').length, count);
    }
    const desktop = width === 1280;
    const {document} = window;
    const original = new Map([...document.querySelectorAll('.portfolio-band')].map(
        panel => [panel.id, [...panel.querySelectorAll('.work-item')]]));
    function visit(hash) {
        window.location.hash = hash;
        window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    }
    assertPinnedCount(0);
    document.getElementById('tile-aws-bag').click();
    assertPinnedCount(desktop ? 1 : 0);
    const label = assertSelection(document, 'aws-bag', original.get('works-aws'));
    assert.equal(label.textContent, '同じカテゴリーの他の作品');
    document.querySelector('.lang-btn[data-lang="zh"]').click();
    assertPinnedCount(desktop ? 1 : 0);
    assert.equal(label.textContent, '同分类其他作品');
    assert.equal(document.querySelector('#tile-aws-bag').ariaLabel, document.querySelector('#work-aws-bag h3').textContent);
    assert.equal(document.querySelector('#works-aws [data-i18n="aws_shirt_title"]').textContent, 'UG | 社区 T 恤');
    visit('#work-museum-insect');
    assertPinnedCount(desktop ? 2 : 0);
    assert.equal(assertSelection(document, 'museum-insect', original.get('works-museum')).textContent, '同分类其他作品');
    assert.equal(document.querySelector('#works-museum [data-i18n="museum_mushi_title"]').textContent,
        '昆虫音乐会 | 虫鸣互动音乐游戏');
    for (const slug of ['student-braille', 'student-mush', 'student-ma']) {
        visit('#work-' + slug);
        assertPinnedCount(desktop ? 7 : 0);
        assertSelection(document, slug, original.get('works-student'));
        assert.equal(document.querySelector('.work-item-spacer .work-item-spacer'), null);
    }
    visit('#works-student');
    assertPinnedCount(desktop ? 7 : 0);
    assert.deepEqual([...document.querySelectorAll('#works-student .work-item')], original.get('works-student'));
    assert.equal(document.querySelector('.portfolio-grid .related-works-label, .work-item--featured'), null);
    const track = document.querySelector('#works-student .work-images-scroll');
    window.dispatchEvent(new window.Event('scroll'));
    if (desktop) {
        assert.match(track.style.transform, /translateX/);
        const item = track.closest('.work-item');
        const originalHeight = window.innerHeight;
        window.innerHeight = 479; // 400px items no longer fit below the navbar.
        window.dispatchEvent(new window.Event('resize'));
        assertPinnedCount(0);
        window.innerHeight = 480;
        window.innerWidth = 769;
        window.dispatchEvent(new window.Event('resize'));
        assertPinnedCount(7);
        assert.equal(item.style.top, '80px');
        window.innerHeight = originalHeight;
        window.innerWidth = 768;
        window.dispatchEvent(new window.Event('resize'));
        assertPinnedCount(0);
        assert.equal(item.style.position, '');
        assert.equal(item.style.top, '');
        assert.equal(track.style.transform, '');
        window.innerWidth = width;
        window.dispatchEvent(new window.Event('resize'));
    } else {
        assertPinnedCount(0);
        assert.equal(track.style.transform, '');
        assert.equal(track.closest('.work-item').style.position, '');
    }
    visit('#works-aws');
    assertPinnedCount(desktop ? 1 : 0);
    visit('#work-lab-plog');
    assertSelection(document, 'lab-plog', original.get('works-lab'));
    assertPinnedCount(desktop ? 5 : 0);
    window.document.querySelector('#detail-back').click();
    assertPinnedCount(0);
    assert.equal(window.document.querySelector('#works-aws [data-i18n="aws_shirt_title"]').textContent, 'UG | 社区 T 恤');
    document.querySelector('.lang-btn[data-lang="en"]').click();
    document.getElementById('tile-museum-insect').click();
    assert.equal(assertSelection(document, 'museum-insect', original.get('works-museum')).textContent, 'More in this category');
    assertPinnedCount(desktop ? 2 : 0);
    document.getElementById('detail-back').click();
    assert.equal(document.activeElement.id, 'tile-museum-insect');
    assertPinnedCount(0);
    assert.deepEqual(errors, []);
    window.close();
});
}
