# HouseLab

[Open the demo](https://brotatotes.github.io/houselab/) · [Model format](FORMAT.md)

Explore two fictional houses, try a furniture layout at full scale, and walk through it. No account or installed app required. Use a recent browser with WebGL 2.

- **3D**: drag to orbit, pinch or scroll to zoom, toggle the roof or adjust the light. Choose the model name → **Linden · 2 floors** → **Replace model** for the second example.
- **Plan**: measure between snap points. **Layout** lets you move, rotate or resize furniture, save alternatives and compare them. Edit lengths in millimetres. Room spans follow wall centre lines.
- **Walk**: drag to look, move with WASD or the on-screen controls. Use E near a door. Switch floors with the floor selector rather than climbing stairs.
- **Files**: download your working model before switching or reloading. Named layouts stay in this browser, not in a cloud account. Unsaved edits can be lost.

## Privacy and accuracy

This repository contains only synthetic examples. HouseLab does not upload your import files. Web hosting still receives ordinary requests for the application. Browser storage is local to your browser and shared by sites on the same origin, not encrypted private storage. For personal floor plans, serve a local copy on your own machine and use anonymous names. Do not submit real addresses, personal models, photos or plans in issues or pull requests.

Dimensions may be estimates. Check critical clearances on site. A scene is not a survey, construction drawing, safety assessment or guarantee of fit.

## Local use

From an extracted copy of this project, run `python3 -m http.server 41837 --bind 127.0.0.1` and visit <http://127.0.0.1:41837/>. Stop with Ctrl+C. Keep private files outside the served folder. Run `node --test` to check the model logic. Three.js and OrbitControls are bundled under the [Three.js license](vendor/LICENSE).
