document.addEventListener('DOMContentLoaded', () => {
    const home = document.getElementById('home-page');
    const detailPages = document.getElementById('detail-pages');
    const detailContainer = detailPages.querySelector('.container');
    const categories = [...document.querySelectorAll('#portfolio .portfolio-band')];
    const research = document.getElementById('research-detail');
    const source = document.getElementById('research-source');
    const back = document.getElementById('detail-back');
    const relatedLabel = detailPages.querySelector('.related-works-label');
    const originalOrder = new Map();
    const legacyRoutes = {
        '#works-everyday': 'works-student',
        '#works-concept': 'works-student',
        '#works-koto': 'works-student',
        '#works-mono': 'works-student'
    };
    let homeReturn;
    let renderedHash;

    const listHash = panel => panel === research ? '#research' : '#portfolio';

    function unwrapSpacers() {
        detailPages.querySelectorAll('.work-item-spacer').forEach(spacer => {
            spacer.replaceWith(...spacer.children);
        });
    }

    categories.forEach(panel => detailContainer.appendChild(panel));
    unwrapSpacers();
    categories.forEach(panel => {
        const grid = panel.querySelector('.portfolio-grid');
        originalOrder.set(grid, [...grid.querySelectorAll('.work-item')]);
    });
    source.hidden = false;
    source.querySelectorAll('.reveal-item').forEach(item => item.classList.add('visible'));
    research.appendChild(source);
    const panels = [research, ...categories];

    function arrangeWorks(work) {
        // Detach old spacers first so scroll cleanup cannot move a reordered item back.
        unwrapSpacers();
        const previous = detailPages.querySelector('.work-item--featured');
        if (previous) {
            relatedLabel.hidden = true;
            detailPages.appendChild(relatedLabel);
            const grid = previous.parentElement;
            previous.classList.remove('work-item--featured');
            grid.replaceChildren(...originalOrder.get(grid));
        }
        if (!work) return;

        const grid = work.parentElement;
        grid.prepend(work);
        work.classList.add('work-item--featured');
        if (originalOrder.get(grid).length > 1) {
            // Reuse the node captured by the language switcher at startup.
            relatedLabel.hidden = false;
            work.after(relatedLabel);
        }
    }

    function renderRoute() {
        const hash = window.location.hash;
        if (hash === renderedHash) return;
        renderedHash = hash;
        const id = legacyRoutes[hash] || hash.slice(1);
        const target = document.getElementById(id);
        const work = target?.matches('.portfolio-grid .work-item') ? target : null;
        const selected = work?.closest('.portfolio-band') || panels.find(panel => panel.id === id);
        panels.forEach(panel => { panel.hidden = true; });
        arrangeWorks(work);
        home.hidden = Boolean(selected);
        detailPages.hidden = !selected;
        if (selected) selected.hidden = false;
        window.dispatchEvent(new Event('portfolio:change'));

        if (selected) {
            const destination = listHash(selected);
            const origin = window.history.state?.portfolioReturn;
            homeReturn = origin?.list === destination ? origin : undefined;
            back.href = destination;
            selected.focus({preventScroll: true});
            window.scrollTo(0, 0);
        } else {
            const origin = homeReturn;
            homeReturn = undefined;
            if (origin && (hash === origin.list || hash === origin.homeHash)) {
                document.getElementById(origin.coverId)?.focus({preventScroll: true});
                window.scrollTo(0, origin.scroll);
            } else {
                if (target && home.contains(target)) {
                    target.scrollIntoView?.();
                } else if (origin || !hash) {
                    window.scrollTo(0, 0);
                }
            }
        }
    }

    document.querySelectorAll('.work-tile, #research-cover').forEach(cover => {
        cover.addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            const origin = home.hidden ? homeReturn : {
                coverId: cover.id,
                scroll: window.scrollY,
                homeHash: window.location.hash,
                list: cover.id === 'research-cover' ? '#research' : '#portfolio'
            };
            window.history.pushState(origin ? {portfolioReturn: origin} : null, '', cover.hash);
            renderRoute();
        });
    });
    back.addEventListener('click', event => {
        event.preventDefault();
        window.history.pushState(null, '', back.hash);
        renderRoute();
    });
    window.addEventListener('hashchange', renderRoute);
    window.addEventListener('popstate', renderRoute);
    renderRoute();
}, {once: true});
