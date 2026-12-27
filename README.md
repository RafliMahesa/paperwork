# Paperwork, source code

A PDF and image toolbox that runs entirely in the browser. Licence: GNU AGPL 3.0 or later (see `vercel/licenses.txt`, which also covers the parts made by others).

Build it with Node 20 or newer:

    npm install
    npm run build
    npm test

- `out/vercel/` is the website, ready to deploy.
- `out/paperwork.html` is the same app as one offline file.
- `out/web/` is a version made for a Claude page. It adds two tools that need Claude.

`src/` holds the app. PDFs: `engine.js` and `tools.js` do the work, `tools-ui.js` and `editor.js` are the screens. Images: `img.js`, `pixels.js` and `ai.js` do the work, `image-kit.js`, `image-ui.js` and `photo.js` are the screens. `models/` holds the three small neural networks. `art/src/` and `tools/art.py` draw the 3D pictures.
