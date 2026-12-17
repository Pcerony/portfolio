# Content And Gallery Checks

Run from the website directory:

```sh
python3 -m unittest discover -s tests -v
npm install --prefix /tmp/portfolio-dom-check --no-save jsdom
NODE_PATH=/tmp/portfolio-dom-check/node_modules node --test tests/gallery.test.cjs
node --check portfolio-gallery.js
```

The tests use jsdom to check the two-layer home/detail structure, four category
covers, research entry, hash links, return focus, direct project descriptions,
translations and original concept scrolling initialization. They do not verify
browser rendering or mobile layout.
