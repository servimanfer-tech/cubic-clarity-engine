import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Sigma } from "lucide-react";
import { solveQuartic } from "@/lib/quarticSolver";

type Key = "A" | "B" | "C" | "D" | "E";
const KEYS: Key[] = ["A", "B", "C", "D", "E"];

const PRESETS: { label: string; v: Record<Key, string> }[] = [
  { label: "Roots 1, 2, 3, 4", v: { A: "1", B: "-10", C: "35", D: "-50", E: "24" } },
  { label: "x⁴ + 1 (all complex)", v: { A: "1", B: "0", C: "0", D: "0", E: "1" } },
  { label: "x⁴ − 1", v: { A: "1", B: "0", C: "0", D: "0", E: "-1" } },
  { label: "(x − 1)⁴ (repeated)", v: { A: "1", B: "-4", C: "6", D: "-4", E: "1" } },
];

const fmt = (v: number) => {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a === 0) return "0";
  if (a >= 1e-4 && a < 1e6) return Number(v.toPrecision(12)).toString();
  return v.toExponential(8);
};
const fmtC = (re: number, im: number) =>
  im === 0 ? fmt(re) : `${fmt(re)} ${im < 0 ? "−" : "+"} ${fmt(Math.abs(im))}i`;
const term = (v: number) => `${v < 0 ? "−" : "+"} ${fmt(Math.abs(v))}`;
const fmtFactor = (p: number, q: number) =>
  `x² ${p < 0 ? "−" : "+"} ${fmt(Math.abs(p))}x ${q < 0 ? "−" : "+"} ${fmt(Math.abs(q))}`;

export const QuarticPanel = () => {
  const [c, setC] = useState<Record<Key, string>>(PRESETS[0].v);

  const out = useMemo(() => {
    const n = KEYS.map((k) => Number(c[k]));
    if (n.some((x) => !Number.isFinite(x)) || KEYS.some((k) => c[k].trim() === "")) {
      return { error: "Enter numeric values for A–E." } as const;
    }
    if (n[0] === 0) return { error: "A must be non-zero (fourth-degree equation)." } as const;
    try {
      const r = solveQuartic(n[0], n[1], n[2], n[3], n[4]);
      const mono = n.map((x) => x / n[0]);
      const resid = r.roots.map((z) => {
        let re = 0, im = 0;
        for (const a of mono) {
          const nr = re * z.re - im * z.im + a;
          im = re * z.im + im * z.re;
          re = nr;
        }
        return Math.hypot(re, im);
      });
      return { r, resid } as const;
    } catch (e) {
      return { error: (e as Error).message } as const;
    }
  }, [c]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sigma className="h-4 w-4 text-primary" /> Quartic Ax⁴ + Bx³ + Cx² + Dx + E = 0
        </CardTitle>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Modern version of R. A. Fernández Molina's QuickBASIC program for fourth-degree polynomials
          (2006). The quartic is split into two quadratics through an auxiliary (resolvent) cubic,
          which is now solved with the series of the 2022 paper (Eq. 17 / Eq. 30). Same algorithm as{" "}
          <a className="underline" href="https://pypi.org/project/fmcubic/" target="_blank" rel="noreferrer">
            fmcubic.solve_quartic
          </a>{" "}
          in Python.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {KEYS.map((k) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`q-${k}`} translate="no">{k}</Label>
              <Input
                id={`q-${k}`}
                value={c[k]}
                inputMode="decimal"
                onChange={(e) => setC((prev) => ({ ...prev, [k]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button key={p.label} size="sm" variant="outline" onClick={() => setC(p.v)}>
              {p.label}
            </Button>
          ))}
        </div>

        {"error" in out ? (
          <p className="text-sm text-destructive">{out.error}</p>
        ) : (
          <div className="space-y-3">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Root</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>|f(x)| (monic)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {out.r.roots.map((z, i) => (
                  <TableRow key={i}>
                    <TableCell>x{i + 1}</TableCell>
                    <TableCell className="font-mono" translate="no">{fmtC(z.re, z.im)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{z.im === 0 ? "real" : "complex"}</Badge>
                    </TableCell>
                    <TableCell className="font-mono" translate="no">{out.resid[i].toExponential(2)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="grid gap-2 text-sm md:grid-cols-2">
              <div>
                <span className="text-muted-foreground">Resolvent cubic: </span>
                <span className="font-mono" translate="no">
                  L³ {term(out.r.resolventCoeffs[1])}·L² {term(out.r.resolventCoeffs[2])}·L {term(out.r.resolventCoeffs[3])} = 0
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Chosen L = </span>
                <span className="font-mono" translate="no">{fmt(out.r.L)}</span>{" "}
                <Badge variant="secondary">{out.r.resolvent.method}</Badge>
              </div>
              <div className="md:col-span-2">
                <span className="text-muted-foreground">Factors: </span>
                <span className="font-mono" translate="no">
                  ({fmtFactor(...out.r.factors[0])}) · ({fmtFactor(...out.r.factors[1])})
                </span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
