import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
  classifyStability, depress, fmtC, getStableCubicMetrics, isReal, maxRelRootDifference,
  solveCardano, solveFernandezMolina, solveNewton, type SolveResult,
} from "@/lib/cubicSolvers";
import { AlertTriangle, CheckCircle2, XCircle, Sigma, Activity, FlaskConical, ShieldCheck, ShieldAlert, RotateCcw, Eraser, ExternalLink, GraduationCap, BookOpen, Link as LinkIcon, FileText, FileDown } from "lucide-react";
import { PatelTejaPanel } from "@/components/PatelTejaPanel";
import { QuarticPanel } from "@/components/QuarticPanel";
import authorPhoto from "@/assets/author-fernandez-molina.jpg.asset.json";
import { exportAsPdf, exportAsTxt } from "@/lib/exportResults";

type Coeffs = { A: string; B: string; C: string; D: string };

const DEFAULT_COEFFS: Coeffs = { A: "1", B: "1000000", C: "1", D: "-0.000001" };
const EMPTY_COEFFS: Coeffs = { A: "", B: "", C: "", D: "" };

const PRESETS: Record<string, Coeffs & { label: string; desc: string }> = {
  normal:    { label: "Normal",            desc: "x³−6x²+11x−6 → {1,2,3}",                A: "1", B: "-6", C: "11", D: "-6" },
  threeReal: { label: "3 real roots",      desc: "x³−7x+6 → {−3,1,2} (Δ<0, Eq. 17/30)",       A: "1", B: "0",  C: "-7", D: "6"  },
  doubleRoot:{ label: "Double root (Δ=0)", desc: "(x−1)²(x+2) = x³−3x+2",                  A: "1", B: "0",  C: "-3", D: "2"  },
  qAxis:     { label: "p=0, q≠0 (Eq. 57)", desc: "x³−8=0 → {2, −1±i√3}",                   A: "1", B: "0",  C: "0",  D: "-8" },
  illCond:   { label: "Ill-conditioned",   desc: "x³+10⁶x²+x−10⁻⁶ — coeff. spread 10¹²",  A: "1", B: "1000000", C: "1", D: "-0.000001" },
  buffer:    { label: "Buffer zone",       desc: "x³+0.1x+1: |q²/(4Δ)| ≈ 0.9999 → series-seeded Newton", A: "1", B: "0",  C: "0.1", D: "1" },
};

const Index = () => {
  const [c, setC] = useState<Coeffs>(DEFAULT_COEFFS);

  const A = parseFloat(c.A);
  const B = parseFloat(c.B);
  const Ccoef = parseFloat(c.C);
  const D = parseFloat(c.D);
  const valid = Number.isFinite(A) && Number.isFinite(B) && Number.isFinite(Ccoef) && Number.isFinite(D) && Math.abs(A) > 1e-300;

  const results = useMemo(() => {
    if (!valid) return null;
    const { p, q } = depress(A, B, Ccoef, D);
    const { delta, ratio } = getStableCubicMetrics(A, B, Ccoef, D);
    const fm = solveFernandezMolina(A, B, Ccoef, D);
    const cd = solveCardano(A, B, Ccoef, D);
    const nw = solveNewton(A, B, Ccoef, D);
    const stab = classifyStability(A, B, Ccoef, D);
    return { p, q, delta, ratio, fm, cd, nw, stab };
  }, [A, B, Ccoef, D, valid]);

  const setField = (k: keyof Coeffs) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setC({ ...c, [k]: e.target.value });

  const loadPreset = (key: keyof typeof PRESETS) => {
    const p = PRESETS[key];
    setC({ A: p.A, B: p.B, C: p.C, D: p.D });
  };

  const activePreset = useMemo(() => {
    const eq = (a: string, b: string) => {
      const na = parseFloat(a), nb = parseFloat(b);
      if (!Number.isFinite(na) || !Number.isFinite(nb)) return a === b;
      if (na === nb) return true;
      const scale = Math.max(Math.abs(na), Math.abs(nb), 1);
      return Math.abs(na - nb) / scale < 1e-12;
    };
    return Object.entries(PRESETS).find(([, p]) =>
      eq(p.A, c.A) && eq(p.B, c.B) && eq(p.C, c.C) && eq(p.D, c.D)
    )?.[0] ?? null;
  }, [c]);

  const stabBadge = (lvl: "green" | "yellow" | "red") => {
    if (lvl === "green") return (
      <Badge className="bg-success text-success-foreground gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Stable</Badge>
    );
    if (lvl === "yellow") return (
      <Badge className="bg-warning text-warning-foreground gap-1"><AlertTriangle className="h-3.5 w-3.5" /> Critical zone</Badge>
    );
    return (
      <Badge className="bg-destructive text-destructive-foreground gap-1"><XCircle className="h-3.5 w-3.5" /> Possible error</Badge>
    );
  };

  const chartData = useMemo(() => {
    if (!results) return [];
    const fm = results.fm.convergenceTrace;
    const nw = results.nw.convergenceTrace;
    const len = Math.max(fm.length, nw.length);
    return Array.from({ length: len }, (_, i) => ({
      step: i + 1,
      "Fernández Molina": fm[i] ?? null,
      "Newton-Raphson": nw[i] ?? null,
    }));
  }, [results]);

  // Evaluate f(x) = A x³ + B x² + C x + D for a complex root using Horner's scheme.
  // Returns |f(x)| as a real magnitude (suitable for residual display).
  const evalResidual = (rt: { re: number; im: number }): number => {
    if (!valid) return NaN;
    // Horner over complex numbers: ((A*x + B)*x + C)*x + D
    let zr = A, zi = 0;
    // step 1: z = A*x + B
    const t1r = zr * rt.re - zi * rt.im;
    const t1i = zr * rt.im + zi * rt.re;
    zr = t1r + B; zi = t1i;
    // step 2: z = z*x + C
    const t2r = zr * rt.re - zi * rt.im;
    const t2i = zr * rt.im + zi * rt.re;
    zr = t2r + Ccoef; zi = t2i;
    // step 3: z = z*x + D
    const t3r = zr * rt.re - zi * rt.im;
    const t3i = zr * rt.im + zi * rt.re;
    zr = t3r + D; zi = t3i;
    return Math.hypot(zr, zi);
  };

  const fmtResidual = (v: number): string => {
    if (!Number.isFinite(v)) return "—";
    if (v === 0) return "0.000e+0";
    return v.toExponential(3);
  };

  // Vieta's formulas: for Ax³+Bx²+Cx+D=0, sum of roots = -B/A, product = -D/A.
  const computeVieta = (roots: { re: number; im: number }[]) => {
    let sumRe = 0, sumIm = 0;
    let prRe = 1, prIm = 0;
    for (const rt of roots) {
      sumRe += rt.re; sumIm += rt.im;
      const nr = prRe * rt.re - prIm * rt.im;
      const ni = prRe * rt.im + prIm * rt.re;
      prRe = nr; prIm = ni;
    }
    const expectedSum = -B / A;
    const expectedProd = -D / A;
    const sumErr = Math.hypot(sumRe - expectedSum, sumIm);
    const prodErr = Math.hypot(prRe - expectedProd, prIm);
    // Si el valor esperado es exactamente 0, el error relativo no tiene sentido
    // (dividiría por ~0 amplificando ruido de punto flotante). Usamos error absoluto.
    const sumAbsMode = expectedSum === 0;
    const prodAbsMode = expectedProd === 0;
    const sumRel = sumAbsMode ? 0 : sumErr / Math.abs(expectedSum);
    const prodRel = prodAbsMode ? 0 : prodErr / Math.abs(expectedProd);
    return { sumRe, sumIm, prRe, prIm, expectedSum, expectedProd, sumErr, prodErr, sumRel, prodRel, sumAbsMode, prodAbsMode };
  };

  const fmtSigned = (re: number, im: number): string => {
    if (Math.abs(im) < 1e-12) return re.toFixed(6);
    return `${re.toFixed(6)} ${im >= 0 ? "+" : "-"} ${Math.abs(im).toFixed(6)}i`;
  };

  const renderRoots = (r: SolveResult) => {
    const v = computeVieta(r.roots);
    const sumOk = v.sumAbsMode ? v.sumErr < 1e-10 : v.sumRel < 1e-8; // 1e-6 % == 1e-8
    const prodOk = v.prodAbsMode ? v.prodErr < 1e-10 : v.prodRel < 1e-8;
    return (
      <div className="space-y-2">
        <ul className="space-y-1 font-mono text-sm" translate="no">
          {r.roots.map((rt, i) => {
            const res = evalResidual(rt);
            const tiny = Number.isFinite(res) && res < 1e-6;
            return (
              <li key={i} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-muted-foreground">x{i + 1} =</span>
                <span className="text-foreground">{fmtC(rt)}</span>
                <Badge variant="outline" className="text-[10px] py-0 h-4">
                  {isReal(rt) ? "real" : "complex"}
                </Badge>
                <span
                  className={`text-[11px] ${tiny ? "text-success" : "text-muted-foreground"}`}
                  title="Residual |f(xᵢ)| evaluated by Horner's scheme"
                >
                  f(x{i + 1}) = {fmtResidual(res)}
                </span>
              </li>
            );
          })}
        </ul>
        <div
          className="rounded-md border border-border bg-muted/30 p-2 font-mono text-[11px] space-y-1" translate="no"
          title="Verification via Vieta's relations: sum = -B/A, product = -D/A"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Sum</span>
            <span className={sumOk ? "text-success" : "text-warning"}>
              {sumOk ? "✅" : "⚠️"}{" "}
              {v.sumAbsMode ? `|Δ|=${v.sumErr.toExponential(2)}` : `${(v.sumRel * 100).toExponential(2)}%`}
            </span>
          </div>
          <div className="text-muted-foreground">
            Σxᵢ = <span className="text-foreground">{fmtSigned(v.sumRe, v.sumIm)}</span>
          </div>
          <div className="text-muted-foreground">
            −B/A = <span className="text-foreground">{v.expectedSum.toFixed(6)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
            <span className="text-muted-foreground">Product</span>
            <span className={prodOk ? "text-success" : "text-warning"}>
              {prodOk ? "✅" : "⚠️"}{" "}
              {v.prodAbsMode ? `|Δ|=${v.prodErr.toExponential(2)}` : `${(v.prodRel * 100).toExponential(2)}%`}
            </span>
          </div>
          <div className="text-muted-foreground">
            Πxᵢ = <span className="text-foreground">{fmtSigned(v.prRe, v.prIm)}</span>
          </div>
          <div className="text-muted-foreground">
            −D/A = <span className="text-foreground">{v.expectedProd.toFixed(6)}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">
      <header className="border-b border-border bg-card/40 backdrop-blur">
        <div className="container py-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-md bg-primary text-primary-foreground grid place-items-center font-bold">
              ƒ
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Cubic Solver Lab</h1>
              <p className="text-xs text-muted-foreground">Interactive demonstration based on Fernández Molina et al. (2022)</p>
              <a
                href="https://doi.org/10.1063/5.0073851"
                target="_blank"
                rel="noopener noreferrer"
                className="sm:hidden text-[11px] text-primary hover:underline inline-flex items-center gap-1 mt-1"
              >
                AIP Advances (2022) · DOI 10.1063/5.0073851
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>

          </div>
          <a
            href="https://doi.org/10.1063/5.0073851"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex flex-col items-end gap-0.5 rounded-md border border-primary/40 bg-primary/5 px-3 py-1.5 text-right hover:bg-primary/10 transition-colors group"
            aria-label="Open paper DOI 10.1063/5.0073851 in a new tab"
          >
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Published in</span>
            <span className="text-xs font-medium text-foreground">AIP Advances (2022)</span>
            <span className="text-xs text-primary group-hover:underline inline-flex items-center gap-1">
              DOI: 10.1063/5.0073851
              <ExternalLink className="h-3 w-3" />
            </span>
          </a>

        </div>
      </header>

      <main className="container py-6 space-y-6">
        {/* Welcome line */}
        <div className="rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
          <span className="font-medium text-foreground">Interactive demonstration of cubic equations under numerically delicate conditions,</span>{" "}
          <span className="text-muted-foreground">where different methods may behave differently due to IEEE-754 precision effects and catastrophic cancellation.</span>
        </div>

        {/* Educational demonstration notice */}
        <div className="rounded-md border border-warning/40 bg-warning/5 px-4 py-3 text-sm space-y-1.5">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <GraduationCap className="h-4 w-4 text-warning" />
            Educational Demonstration
          </div>
          <p className="text-muted-foreground leading-relaxed">
            This tool is an independent educational implementation inspired by the cited publication. It is intended for numerical exploration, visualization and educational comparison of methods under different numerical conditions.
          </p>
          <p className="text-muted-foreground leading-relaxed">
            Results shown in this application should not be interpreted as formal validation, proof of superiority, or replacement of the original publication. The peer-reviewed paper remains the authoritative academic reference.
          </p>
        </div>


        {/* Patel-Teja published-benchmark validation — moved above the fold */}
        <PatelTejaPanel />

        {/* Inputs + presets */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sigma className="h-4 w-4 text-primary" /> Polynomial Ax³ + Bx² + Cx + D = 0
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {(["A", "B", "C", "D"] as const).map((k) => (
                  <div key={k} className="space-y-1.5">
                    <Label htmlFor={k} translate="no">{k}</Label>
                    <Input id={k} value={c[k]} onChange={setField(k)} inputMode="decimal" />
                  </div>
                ))}
              </div>
              {!valid && (
                <p className="text-sm text-destructive mt-3">Invalid input. A must be a non-zero finite number.</p>
              )}
              <div className="flex flex-wrap gap-2 mt-4">
                {Object.entries(PRESETS).map(([k, v]) => {
                  const isActive = activePreset === k;
                  return (
                    <Button
                      key={k}
                      size="sm"
                      variant="secondary"
                      title={v.desc}
                      onClick={() => loadPreset(k as keyof typeof PRESETS)}
                      className={isActive ? "border-2 border-primary bg-primary/15 text-foreground hover:bg-primary/20" : ""}
                      aria-pressed={isActive}
                    >
                      {v.label}
                    </Button>
                  );
                })}
                <div className="w-px bg-border mx-1" aria-hidden />
                <Button
                  size="sm"
                  variant="outline"
                  title="Reset to the default example x³+10⁶x²+x−10⁻⁶"
                  onClick={() => setC(DEFAULT_COEFFS)}
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Reset
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  title="Clear all fields"
                  onClick={() => setC(EMPTY_COEFFS)}
                >
                  <Eraser className="h-3.5 w-3.5 mr-1.5" /> Clear
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-primary" /> Stability indicator
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {results ? (
                <>
                  <div>{stabBadge(results.stab.level)}</div>
                  <div className="text-sm text-muted-foreground">{results.stab.reason}</div>
                  <div className="font-mono text-xs space-y-1 pt-2 border-t border-border" translate="no">
                    <div>p = {results.p.toExponential(4)}</div>
                    <div>q = {results.q.toExponential(4)}</div>
                    <div>Δ = {results.delta.toExponential(4)}</div>
                    <div>|q²/(4Δ)| = {Number.isFinite(results.ratio) ? Math.abs(results.ratio).toExponential(4) : "∞ (Δ = 0)"}</div>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Enter valid coefficients.</p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Method results */}
        {results && (
          <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card/40 px-4 py-2.5">
            <div className="text-xs text-muted-foreground">
              Export the current polynomial and computed roots (includes coefficients, methods, iterations, timestamp and DOI reference).
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() =>
                  exportAsTxt({
                    coeffs: { A, B, C: Ccoef, D },
                    presetLabel: activePreset ? PRESETS[activePreset as keyof typeof PRESETS].label : null,
                    results: [results.fm, results.cd, results.nw],
                  })
                }
              >
                <FileText className="h-3.5 w-3.5" />
                Export .TXT
              </Button>
              <Button
                size="sm"
                className="gap-1.5"
                onClick={() =>
                  exportAsPdf({
                    coeffs: { A, B, C: Ccoef, D },
                    presetLabel: activePreset ? PRESETS[activePreset as keyof typeof PRESETS].label : null,
                    results: [results.fm, results.cd, results.nw],
                  })
                }
              >
                <FileDown className="h-3.5 w-3.5" />
                Export .PDF
              </Button>
            </div>
          </div>
          <div className="grid gap-6 lg:grid-cols-3">

            {[results.fm, results.cd, results.nw].map((r, idx) => (
              <Card key={idx} className="border-l-4" style={idx === 0 ? { borderLeftColor: "hsl(var(--primary))" } : undefined}>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span>{r.method}</span>
                    <span className="flex items-center gap-1.5">
                      {r.converged === false && (
                        <Badge className="bg-destructive text-destructive-foreground gap-1 text-[10px]" title={r.notes}>
                          <XCircle className="h-3 w-3" /> Did not converge
                        </Badge>
                      )}
                      <Badge variant="outline" className="font-mono text-[10px]" translate="no">
                        {idx === 2 ? `${r.iterations} iter` : idx === 1 || r.iterations === 0 ? "closed form" : `${r.iterations} terms`}
                      </Badge>
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {renderRoots(r)}
                  {r.notes && <p className="text-xs text-muted-foreground pt-2 border-t border-border">{r.notes}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
          </>
        )}


        {/* Convergence chart */}
        {results && chartData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FlaskConical className="h-4 w-4 text-primary" /> Convergence of x₁ approximation
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="step"
                      stroke="hsl(var(--muted-foreground))"
                      label={{ value: "step (term / iteration)", position: "insideBottom", offset: -2, fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      tick={{ fontSize: 11 }}
                      domain={["auto", "auto"]}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "hsl(var(--popover))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Line
                      type="monotone"
                      dataKey="Fernández Molina"
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="Newton-Raphson"
                      stroke="hsl(var(--success))"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Comparator */}
        {results && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Comparator — root-set differences</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Method</TableHead>
                    <TableHead>Roots (sorted)</TableHead>
                    <TableHead>Steps</TableHead>
                    <TableHead className="text-right">Max. relative difference vs reference</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[results.fm, results.cd, results.nw].map((r) => {
                    const isFM = r === results.fm;
                    // Per-root relative difference: a wrong tiny root is not hidden by a huge one.
                    const rel = maxRelRootDifference(r.roots, results.fm.roots);
                    const fails = !isFM && rel > 1e-5;
                    const matches = !isFM && rel <= 1e-5;
                    const sorted = [...r.roots].sort((a, b) => a.re - b.re || a.im - b.im);
                    return (
                      <TableRow key={r.method}>
                        <TableCell className="font-medium">
                          {r.method}
                          {r.converged === false && <div className="text-[11px] text-destructive">did not converge</div>}
                        </TableCell>
                        <TableCell className="font-mono text-xs" translate="no">
                          {sorted.map((z, i) => <div key={i}>{fmtC(z)}</div>)}
                        </TableCell>
                        <TableCell className="font-mono text-xs" translate="no">{r === results.nw ? `${r.iterations} iter` : r === results.cd || r.iterations === 0 ? "closed form" : `${r.iterations} terms`}</TableCell>
                        <TableCell className="text-right font-mono text-xs" translate="no">
                          <div className="flex items-center justify-end gap-2">
                            <span translate="no">{isFM ? "—" : rel.toExponential(2)}</span>
                            {fails && (
                              <Badge className="bg-destructive text-destructive-foreground gap-1 text-[10px]" title="At least one root differs from the reference by more than 1e-5 (relative).">
                                <AlertTriangle className="h-3 w-3" /> Numerical sensitivity
                              </Badge>
                            )}
                            {matches && (
                              <Badge className="bg-success text-success-foreground gap-1 text-[10px]">
                                <CheckCircle2 className="h-3 w-3" /> Match
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              <p className="text-xs text-muted-foreground pt-3">
                Reference: the Fernández Molina roots after a final Newton polish on the original polynomial, which brings
                every root to full double precision. Each root is compared with its own size, over the best pairing of roots.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Quartic: modern version of Ramón's 2006 QuickBASIC program */}
        <QuarticPanel />

        {/* Technical fidelity block */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" /> Technical fidelity to the paper
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-6 text-sm">
              <div>
                <p className="font-medium text-success mb-2 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" /> Faithfully implemented
                </p>
                <ul className="space-y-1 text-muted-foreground list-disc pl-5">
                  <li>Eq. (4)–(5): depression coefficients p, q</li>
                  <li>Eq. (7): discriminant Δ = q²/4 + p³/27</li>
                  <li>Eq. (17): Series A with incremental binomial recurrence</li>
                  <li>Eq. (30): Series B with incremental binomial recurrence</li>
                  <li>Eq. (37) + (58): special curve p³+27q²/2 = 0 (closed form)</li>
                  <li>Eq. (17) / (30) also for Δ&lt;0 (three real roots), as in the paper</li>
                  <li>Eq. (48)–(53): stabilized deflation with sign(B+Ax₁) and c = −D/x₁</li>
                  <li>Eq. (57): q-axis branch p=0, q≠0 (closed form)</li>
                  <li>Δ = 0 closed form: y₁=−(4q)^⅓, then Eq. (48)–(53)</li>
                  <li>Patel-Teja propylene cases Z, ρ, V (Tables I–II) reproduced and tested</li>
                  <li>IEEE-754 safe cube root (Math.cbrt for q&lt;0)</li>
                </ul>
              </div>
              <div>
                <p className="font-medium text-warning mb-2 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4" /> Practical simplifications
                </p>
                <ul className="space-y-1 text-muted-foreground list-disc pl-5">
                  <li>Eq. (47) a-priori bound: replaced by empirical |term|&lt;ε stop</li>
                  <li>Coefficients divided by A and rescaled by a power of 2 before solving, so huge or tiny coefficients do not overflow</li>
                  <li>Final Newton polish of all roots on the original polynomial (recovers digits lost in x₁ = y₁ − B/(3A) when roots differ a lot in size)</li>
                  <li>Buffer zone |ratio−1| &lt; {0.05}: 60-term series used as Newton-Raphson seed</li>
                  <li>Eq. (55)–(56): complex pairs computed by quadratic deflation, not via ω₁,ω₂</li>
                  <li>Double-precision IEEE-754 only; no arbitrary precision mode</li>
                  <li>If a series hits the term limit before converging, its sum is polished with Newton</li>
                </ul>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-border">
              <p className="font-medium text-foreground mb-2 flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-warning" /> Numerical Precision Note — Patel–Teja Benchmark
              </p>
              <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">
                <p>
                  In cases <span className="font-mono text-foreground" translate="no">Z</span> and <span className="font-mono text-foreground" translate="no">V</span>, q²/4 and p³/27 nearly cancel, so in IEEE-754 double precision (ε ≈ 2.2×10⁻¹⁶) the discriminant Δ keeps only about two correct digits.
                </p>
                <p>
                  The Fernández Molina series of Eq. (30) does not need Δ itself, only the ratio 4Δ/q² ≈ −5×10⁻¹⁵, so its first terms already fix the largest root. The physical root then follows from Eqs. (48)–(53) with c = −D/x₁, which avoids cancellation. The app matches a 60-digit reference: Z ≈ 8.7654910×10⁻¹⁰ (the paper's value) and V ≈ 1.062627002, where the paper prints 1.062627261 (its last three digits differ slightly from the exact root).
                </p>
                <p>
                  Cardano's formula, run in the same double precision, also fails for Z and V, as the paper reports in Table II. The wrong digits are not the same as in the paper, because they depend on the exact order of the floating-point operations. Case <span className="font-mono text-foreground" translate="no">ρ</span> is well conditioned and both methods agree with the paper.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-primary" />
              About the Paper
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 text-sm leading-relaxed">
            <div>
              <h4 className="font-medium text-foreground mb-1">What is a cubic equation?</h4>
              <p className="text-muted-foreground">
                A cubic equation is a mathematical expression of the form{" "}
                <span className="font-mono text-foreground" translate="no">Ax³ + Bx² + Cx + D = 0</span>.
                Solving it means finding the values of <span className="font-mono" translate="no">x</span> that
                make the equation true. Unlike a straight line or a parabola, a cubic curve can
                bend twice, so it can have up to three solutions (called <em>roots</em>).
              </p>
            </div>

            <div>
              <h4 className="font-medium text-foreground mb-1">Why are cubic equations important?</h4>
              <p className="text-muted-foreground">
                Cubic equations appear naturally in many real-world problems: the behavior of
                gases and liquids (equations of state in thermodynamics), structural engineering,
                fluid dynamics, electrical circuits, computer graphics, robotics, and physics
                simulations. Anywhere a quantity grows or relates to a cubed dimension, a cubic
                equation is often hiding underneath.
              </p>
            </div>

            <div>
              <h4 className="font-medium text-foreground mb-1">What problem does the paper address?</h4>
              <p className="text-muted-foreground">
                Classical methods to solve cubics (such as Cardano's formula, dating back to the
                16th century) work well in most cases, but they can lose accuracy when the
                coefficients are very large, very small, or close to special configurations.
                The paper proposes an alternative approach that converges rapidly to the roots,
                including in scenarios where the traditional formulas struggle due to the finite
                precision of computers.
              </p>
            </div>

            <div>
              <h4 className="font-medium text-foreground mb-1">Why does numerical stability matter?</h4>
              <p className="text-muted-foreground">
                Computers cannot store numbers with infinite precision. They use a standard
                called IEEE-754 double precision, which keeps roughly 15–17 significant digits.
                When a calculation subtracts two numbers that are nearly equal, most of those
                digits cancel out and the remaining error becomes dominant — a phenomenon known
                as <em>catastrophic cancellation</em>. A numerically stable method is one that
                avoids amplifying this error, so the final result stays trustworthy even on
                challenging inputs.
              </p>
            </div>

            <div>
              <h4 className="font-medium text-foreground mb-1">What is explored in this demonstration?</h4>
              <p className="text-muted-foreground">
                This application lets you experiment with cubic equations and compare three
                solvers side by side: the method proposed by Fernández Molina et al., the
                classical Cardano formula, and Newton-Raphson iteration. You can load
                preconfigured cases (normal roots, three real roots, double root, ill-conditioned
                coefficients, the convergence buffer zone) or enter your own coefficients, and
                compare against the Patel–Teja propylene benchmark from the paper in its own panel. The goal is purely educational: to make the behavior of
                different numerical methods visible and tangible, not to claim that any single
                method is universally superior.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>

          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <GraduationCap className="h-4 w-4 text-primary" />
              About the Author
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row gap-6">
              <div className="flex-shrink-0 flex sm:block justify-center">
                <img
                  src={authorPhoto.url}
                  alt="Ramón Alfredo Fernández Molina"
                  className="h-36 w-36 rounded-full object-cover border border-border shadow-sm"
                  loading="lazy"
                />
              </div>

              <div className="flex-1 space-y-3 text-sm leading-relaxed">
                <p className="text-foreground">
                  <span className="font-medium">Ramón Alfredo Fernández Molina</span> is an independent researcher from Ejido, Mérida, Venezuela. When the paper was published he was affiliated with the Universidad Politécnica Territorial de Mérida (UPTM).
                </p>
                <p className="text-muted-foreground">
                  He is the first author of the peer-reviewed paper{" "}
                  <em className="text-foreground">"A rapidly convergent method for solving third-order polynomials"</em>, published in{" "}
                  <span className="text-foreground">AIP Advances</span> on April 1, 2022. The paper is open access and is listed on his ORCID, ResearchGate and Google Scholar profiles.
                </p>
                <p className="text-muted-foreground">
                  It has been cited in later work, including{" "}
                  <a
                    href="https://doi.org/10.1103/9swg-ndgx"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground underline underline-offset-2 hover:text-primary"
                  >
                    Brahma, Iles, Schérer &amp; Schutz, "Resonant axion and dark photon production in magnetic white dwarfs", Phys. Rev. D 113, 083010 (2026)
                  </a>
                  .
                </p>
                <p className="text-muted-foreground">
                  The purpose of this project is to provide an educational and interactive exploration inspired by the published research.
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <Button size="sm" variant="outline" asChild className="gap-1.5">
                    <a href="https://doi.org/10.1063/5.0073851" target="_blank" rel="noopener noreferrer">
                      <BookOpen className="h-3.5 w-3.5" />
                      DOI: 10.1063/5.0073851
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" asChild className="gap-1.5">
                    <a href="https://orcid.org/0000-0001-8399-2647" target="_blank" rel="noopener noreferrer">
                      <LinkIcon className="h-3.5 w-3.5" />
                      ORCID: 0000-0001-8399-2647
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" asChild className="gap-1.5">
                    <a href="https://www.researchgate.net/profile/Ramon-Alfredo-Fernandez-Molina" target="_blank" rel="noopener noreferrer">
                      <LinkIcon className="h-3.5 w-3.5" />
                      ResearchGate
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" asChild className="gap-1.5">
                    <a href="https://scholar.google.com/citations?user=ywKP-2AAAAAJ" target="_blank" rel="noopener noreferrer">
                      <LinkIcon className="h-3.5 w-3.5" />
                      Google Scholar
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" asChild className="gap-1.5">
                    <a href="https://www.linkedin.com/in/ramon-alfredo-fernandez-molina-48b499412/" target="_blank" rel="noopener noreferrer">
                      <LinkIcon className="h-3.5 w-3.5" />
                      LinkedIn
                      <ExternalLink className="h-3 w-3 opacity-60" />
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>



        <footer className="border-t border-border pt-4 pb-6 mt-4 space-y-2 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">Academic attribution</p>
          <p>
            <span className="text-foreground">
              Fernández Molina, R. A.; Sigalotti, L. Di G.; Rendón, O.; Mejias, A. J.
            </span>{" "}
            (2022). <em>A rapidly convergent method for solving third-order polynomials.</em>{" "}
            <span className="text-foreground">AIP Advances</span> 12, 045002. DOI:{" "}
            <a
              href="https://doi.org/10.1063/5.0073851"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              10.1063/5.0073851
            </a>
            .
          </p>
          <p>
            This interactive demo is maintained by the family of the first author, R. A. Fernández Molina,
            as an educational implementation of the published method. All theoretical content belongs to the
            cited authors; the peer-reviewed paper remains the authoritative reference.
          </p>
        </footer>
      </main>
    </div>
  );
};

export default Index;
