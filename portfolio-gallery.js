document.addEventListener('DOMContentLoaded', () => {
    const home = document.getElementById('home-page');
    const detailPages = document.getElementById('detail-pages');
    const detailContainer = detailPages.querySelector('.container');
    const categories = [...document.querySelectorAll('#portfolio .portfolio-band')];
    const research = document.getElementById('research-detail');
    const source = document.getElementById('research-source');
    const back = document.getElementById('detail-back');
    const legacyRoutes = {
        '#works-everyday': 'works-student',
        '#works-concept': 'works-student',
        '#works-koto': 'works-student',
        '#works-mono': 'works-student'
    };
    let homeReturn;
    let renderedHash;

    const listHash = panel => panel === research ? '#research' : '#portfolio';

    // Move existing content into the second layer without rebuilding projects.
    categories.forEach(panel => detailContainer.appendChild(panel));
    source.hidden = false;
    source.querySelectorAll('.reveal-item').forEach(item => item.classList.add('visible'));
    research.appendChild(source);
    const panels = [research, ...categories];

    function renderRoute() {
        const hash = window.location.hash;
        if (hash === renderedHash) return;
        renderedHash = hash;
        const id = legacyRoutes[hash] || hash.slice(1);
        const selected = panels.find(panel => panel.id === id);
        home.hidden = Boolean(selected);
        detailPages.hidden = !selected;
        panels.forEach(panel => { panel.hidden = panel !== selected; });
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
            if (origin && (hash === origin.list || (!hash && origin.fromUnanchoredHome))) {
                document.getElementById(origin.coverId)?.focus({preventScroll: true});
                window.scrollTo(0, origin.scroll);
            } else {
                const destination = document.getElementById(id);
                if (destination && home.contains(destination)) {
                    destination.scrollIntoView?.();
                } else if (origin || !hash) {
                    window.scrollTo(0, 0);
                }
            }
        }
    }

    document.querySelectorAll('.category-cover, #research-cover').forEach(cover => {
        cover.addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            const origin = home.hidden ? homeReturn : {
                coverId: cover.id,
                scroll: window.scrollY,
                fromUnanchoredHome: !window.location.hash,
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
});
