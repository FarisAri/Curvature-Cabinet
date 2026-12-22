# Curvature Cabinet

An interactive 3D differential geometry lab that runs in your browser. Slide a brass pin over a surface and watch its curvature, geodesics, parallel transport and Gauss map update live.

![A tour of the app: curvature on a torus, geodesics on an ellipsoid, parallel transport on a sphere, the Gauss map and a knot](media/hero.gif)

It looks like a museum case of 19th-century plaster math models: plaster surfaces, brass wire, dark red velvet. Curvature is painted on as pigment, red where it is positive and blue where it is negative.

**[Download the full 70-second tour (MP4)](media/tour.mp4?raw=true)**

## Run it

There is nothing to install. Clone the repo and open `index.html` in any modern browser:

```sh
git clone https://github.com/FarisAri/Curvature-Cabinet.git
cd Curvature-Cabinet
open index.html        # macOS. On Linux use xdg-open, on Windows use start
```

You need WebGL, and an internet connection for the libraries and fonts, which load from a CDN.

## What's inside

### Curvature

Drag the pin and see how the surface bends there: the tangent plane, the normal, the two principal directions and the best-fit circle in any direction you choose. The panel shows $K$, $H$, $k_1$, $k_2$ and both fundamental forms.

![The pin sliding from the outside of a torus to the inside, then a catenoid bending into a helicoid](media/curvature.gif)

In the second half, a catenoid bends into a helicoid. The shape changes completely and $K$ at the pin does not, which is Gauss's *Theorema Egregium*. [Download this clip (MP4)](media/curvature.mp4?raw=true)

### Geodesics

Shoot a fan of straightest paths, or one long path, and compare the wavefront with a circle on flat paper.

![A fan of geodesics on an ellipsoid forming a four-pointed star, then one geodesic winding around a torus](media/geodesics.gif)

The red star is where neighbouring paths first cross, called the conjugate locus. Nothing in the code draws a star. It appears because each path carries a Jacobi field, and the app marks where that field reaches zero. [Download this clip (MP4)](media/geodesics.mp4?raw=true)

### Parallel transport

Carry an arrow around a loop without ever turning it within the surface. It comes home rotated by the curvature it went around. Use a circle, or draw your own loop.

![An arrow carried around a circle on a sphere returning rotated by 90 degrees, then the reverse on a pseudosphere](media/transport.gif)

[Download this clip (MP4)](media/transport.mp4?raw=true)

### Gauss map

Send every point to the tip of its unit normal and watch the surface wrap onto a sphere. On closed surfaces, the total curvature stays fixed however you reshape them.

![A torus morphing onto the unit sphere of its normals, then an ellipsoid being squashed while its total curvature stays the same](media/gauss.gif)

[Download this clip (MP4)](media/gauss.mp4?raw=true)

### Space curves

Ride the Frenet frame along a knot, with its curvature and torsion plotted as you go. You can also type $\kappa(s)$ and $\tau(s)$ and let the curve grow from them.

![The Frenet frame riding along a trefoil knot, then a ribbon twisting along a torus knot](media/curves.gif)

[Download this clip (MP4)](media/curves.mp4?raw=true)

### The collection

![Klein bottle, breather surface, Boy's surface, Kuen's surface, egg box and seashell](media/models.gif)

- **18 surfaces:** torus, sphere, ellipsoid, dome to saddle, catenoid and helicoid, rolled paper, Enneper surface, monkey saddle, egg box, pseudosphere, Dini's surface, breather, Kuen's surface, Möbius strip, Klein bottle, Boy's surface, Flamm's paraboloid and seashell.
- **10 curves:** trefoil, helix, torus knot, figure-eight knot, Viviani's curve, tennis-ball seam, loxodrome, twisted cubic, Euler spiral, and one defined only by its curvature and torsion.
- **Your own:** edit any formula and every mode keeps working on it.

[Download this clip (MP4)](media/models.mp4?raw=true)

## Controls

| To do this | Do this |
| --- | --- |
| Move the pin | Drag it, or click anywhere on the model |
| Change direction | Drag the tip of the brass arrow, or drag on the curvature plot |
| Turn the model | Drag anywhere else, or use the arrow keys |
| Zoom | Scroll, pinch, or press `+` and `-` |
| Reshape a model | Move its sliders, or press **Animate** |
| Move along a curve | Drag the bead, or drag on the plot |
| Draw a loop | In Transport, press **Draw a loop** and draw on the model |

Each mode ends with a **Try this** list of ready-made experiments.

## Typing your own formulas

Open **Edit the formula** under any model. For example, a torus with a ripple:

```text
x = (1.4 + 0.5cos(v) + a sin(3u)) cos(u)
y = (1.4 + 0.5cos(v) + a sin(3u)) sin(u)
z = 0.6sin(v) + a cos(3u)
```

- **Variables:** `u` and `v` for surfaces, `t` for curves, `s` for curves given by $\kappa$ and $\tau$.
- **Sliders:** use any of `a`, `b`, `c`, `d` and each one becomes a slider.
- **Constants:** `pi` and `e`.
- **Operators:** `+ - * / ^`. You can skip the multiplication sign, so `2u` and `u v` both work.
- **Functions:** `sin cos tan sec csc cot`, `asin acos atan`, `sinh cosh tanh sech csch coth`, `exp ln sqrt abs`.

Your last custom surface and curve are saved in your browser.

## How the math works

The engine is just over 400 lines of plain JavaScript in [`src/engine.js`](src/engine.js), with no dependencies.

**Exact derivatives.** Formulas are parsed and compiled to a short list of operations that run on 2-jets. Every intermediate value carries all its derivatives up to second order, so nothing on a surface is estimated by finite differences:

```math
\left(f,\; f_u,\; f_v,\; f_{uu},\; f_{uv},\; f_{vv}\right)
```

**Curvature.** With $g$ and $h$ the first and second fundamental forms:

```math
K=\frac{\det h}{\det g},\qquad H=\tfrac12\,\mathrm{tr}\left(g^{-1}h\right),\qquad k_{1,2}=H\pm\sqrt{H^2-K}
```

The sign convention is $h_{ij}=\langle \mathbf r_i,\mathbf N_j\rangle$, so a sphere with its normal pointing out has positive principal curvatures. Many books use the opposite sign for $k_1$, $k_2$ and $H$. The sign of $K$ is the same either way.

**Geodesics.** Each path is integrated with fourth-order Runge–Kutta, together with a Jacobi field that measures how fast neighbouring paths spread:

```math
\ddot u^k+\Gamma^k_{ij}\,\dot u^i\dot u^j=0,\qquad J''=-KJ,\quad J(0)=0,\; J'(0)=1
```

The first zero of $J$ gives the conjugate locus, and integrating $|J|$ over all directions gives the wavefront length.

**Parallel transport.** The arrow is carried around the loop by

```math
\dot V^k=-\Gamma^k_{ij}\,\dot u^i V^j
```

and its final angle is compared with the curvature inside the loop, which is computed separately. The two numbers in the panel come from different calculations, so their agreement is a real check:

```math
\Delta\varphi=\iint_D K\,dA
```

**Total curvature.** For closed surfaces, the app integrates $K$ over the whole surface and compares it with the Gauss–Bonnet theorem:

```math
\iint_S K\,dA=2\pi\,\chi(S)
```

## Tests

```sh
npm test
```

The tests need only Node, with nothing to install. They compare the engine with results that are known exactly:

| Check | Expected |
| --- | --- |
| Total curvature of the sphere, torus, Klein bottle and Boy's surface | $4\pi$, $0$, $0$ and $2\pi$ |
| Pseudosphere, Kuen's surface and the breather | $K=-1$ everywhere sampled |
| Catenoid bending into a helicoid | $K$ unchanged |
| Geodesics on a sphere | Great circles, with $J=\sin r$ |
| Long geodesic on a torus | Clairaut's constant is conserved |
| Loops at random places on 11 surfaces | Transport angle matches enclosed curvature |
| A curve grown from constant $\kappa$ and $\tau$ | A helix |

## Project layout

```text
index.html            The finished app, in one file
src/engine.js         Parser, derivatives, curvature, geodesics, transport, curves
src/models.js         Every surface and curve, as formulas
src/app.js            Rendering, controls and interaction
src/page.html         Markup and styles
tools/build.js        Joins src/ into index.html
tools/record.js       Films the app, one frame at a time, into media/*.mp4
tools/gifs.sh         Makes the GIFs and the tour from those clips
test/engine.test.js   The tests above
```

Edit the files in `src/`, then run `npm run build`. Don't edit `index.html` by hand, since the build overwrites it.

### Adding a model

Add an entry to `src/models.js` and rebuild. The app works out for itself how the edges join, whether there are poles, and whether the surface is one-sided.

```js
cone: { name: 'Cone', note: 'Flat everywhere except at its tip.',
  x: 'v cos(u)', y: 'v sin(u)', z: '-a v', u0: '0', u1: '2pi', v0: '0.05', v1: '1.4',
  P: { a: [1, 0.2, 2, 0.01] },   // start, min, max, step
  res: [120, 40], grid: [24, 8], pin: [0.8, 0.5] },
```

### Recording the clips

```sh
npm install
npm run record                      # everything
node tools/record.js gauss curves   # only these clips
sh tools/gifs.sh                    # rebuild the GIFs and the tour from the clips
```

This needs `ffmpeg`, `bc` and Chrome. Set `CHROME` to your browser's path if it isn't at `/usr/bin/google-chrome`.

## Credits

- [three.js](https://threejs.org) r128 for rendering and [KaTeX](https://katex.org) for formulas, both MIT licensed.
- [Old Standard TT](https://fonts.google.com/specimen/Old+Standard+TT) and [Alegreya Sans](https://fonts.google.com/specimen/Alegreya+Sans), both under the SIL Open Font License.
