# Cubic Solver Lab

Interactive demonstration of the Fernández Molina series method for cubic equations:

> R. A. Fernández Molina, L. Di G. Sigalotti, O. Rendón and A. J. Mejias,
> "A rapidly convergent method for solving third-order polynomials",
> *AIP Advances* 12(4), 045002 (2022). https://doi.org/10.1063/5.0073851

Live site: https://cubic-clarity-engine.vercel.app

The app solves Ax³ + Bx² + Cx + D = 0 with the method of the paper (Series A, Eq. 17, and
Series B, Eq. 30, plus the closed forms and the deflation of Eqs. 48–53). It compares the result
with Cardano's formula and Newton-Raphson, and reproduces the paper's Patel-Teja propylene
benchmark (Tables I and II). It also solves quartics with the resolvent-cubic method of
Ramón A. Fernández Molina's 2006 program.

Practical additions over the paper, stated in the app:

- coefficients are divided by A and rescaled by a power of 2 before solving;
- every root gets a final Newton polish on the original polynomial;
- near |q²/(4Δ)| = 1, where the series converges slowly, the series seeds Newton-Raphson.

The Python reference implementation is [fmcubic](https://github.com/cubic-solvers/fmcubic)
(`pip install fmcubic`).

## Development

```sh
npm install
npm run dev     # local server
npm test        # unit tests (vitest)
npm run build   # production build
```

Pushes to `main` deploy to Vercel automatically.
