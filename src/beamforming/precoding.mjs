// Centering the four-element ULA removes a per-column phase, making A^H A real.
export function steering(angle, spacing) {
  const phase = 2 * Math.PI * spacing * Math.sin(angle * Math.PI / 180);
  return [-1.5, -.5, .5, 1.5].flatMap(i => [Math.cos(i*phase)/2, Math.sin(i*phase)/2]);
}

export function gain(w, h) {
  let re = 0, im = 0;
  for (let i = 0; i < 4; i++) {
    re += w[2*i]*h.real[i] + w[2*i+1]*h.imag[i];
    im += w[2*i]*h.imag[i] - w[2*i+1]*h.real[i];
  }
  return re*re + im*im;
}

// Solve (A^H A + D) X = I with partial pivoting, then normalize each A X column.
export function precoder(columns, loading) {
  const n = columns.length;
  const rows = columns.map((a,i) => [
    ...columns.map((b,j) => a.reduce((s,x,k) => s+x*b[k],0) + (i===j ? loading[i] : 0)),
    ...columns.map((_,j) => Number(i===j))
  ]);
  for (let i=0; i<n; i++) {
    let pivot = i;
    for (let j=i+1; j<n; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot=j;
    if (Math.abs(rows[pivot][i]) < 1e-9) return null;
    [rows[i],rows[pivot]] = [rows[pivot],rows[i]];
    const divisor = rows[i][i];
    rows[i] = rows[i].map(x => x/divisor);
    for (let j=0; j<n; j++) if (j!==i) {
      const scale = rows[j][i];
      rows[j] = rows[j].map((x,k) => x-scale*rows[i][k]);
    }
  }
  return columns.map((a,i) => {
    const w = a.map((_,k) => columns.reduce((sum,b,j) => sum+b[k]*rows[j][n+i],0));
    const norm = Math.hypot(...w);
    return w.map(x => x/norm);
  });
}
