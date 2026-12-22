# God jul from Filidor, Firuze and Tor Erik

[Open the Christmas card](https://jedimemo.github.io/catlego/) in a modern browser. Everything runs locally. WebGL 2 powers the cabin, rotation and construction. Without it the greeting, cat portrait and Web Audio player are still available.

- The playlist starts with **Glade jul** automatically or on the first interaction if the browser requires it. Use the music switch to mute it. The arrow opens the song picker. The player synthesizes instrumental versions of [Glade jul](https://hymnary.org/tune/stille_nacht_gruber), [O Tannenbaum](https://hymnary.org/tune/o_tannenbaum_german) and [Deck the Halls](https://www.hymnary.org/tune/nos_galan_welsh), plus the original **Jul i stua**. The linked entries document the underlying melodies. All arrangements are made for this card.
- **Bygg julekortet** starts the 40-second build. Drag the slider to see how each piece moves from one of six piles to the model. Drag the model or use the arrow keys to turn it. Home restores the front view.
- Reduced motion freezes the hearth and dust and places bricks directly.

Run `npm ci` and `npm run dev` to work on the card. `npm run build` type-checks the TypeScript, builds the static website in `dist/` and bundles the standalone HTML in `output/`. The Pages workflow publishes `dist/` on pushes to `main`. Open `output/God-jul.html` to play the card offline. The production build includes licenses in `credits.txt`.

The room is built in Three.js. Two light levels rendered at each resize provide the shading for the animated fire. [Ashlar](https://github.com/JedimEmO/ashlar) provides the oak, dressed stone and flooring, with the same sRGB and linear map conventions as Relight. The finished front view uses a transparent studio render of the model. Dragging and building use instanced geometry from the same 4,794-piece LeoCAD file.

All runtime assets are included. To regenerate the texture maps, run `python3 tools/cabin_textures.py /path/to/ashlar` with Pillow and the zstd command installed. To regenerate the piece data, export [the hollow MPD](output/Winter-Hollow.mpd) from LeoCAD as Wavefront OBJ, then run `python3 tools/card_model.py /path/to/hollow.obj /path/to/ldraw` with NumPy installed.
