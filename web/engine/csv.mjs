export function csv(rows) {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const q = (v) => {
    let s = String(v ?? '');
    if (typeof v === 'string' && /^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return (
    [keys.map(q).join(','), ...rows.map((row) => keys.map((k) => q(row[k])).join(','))].join('\r\n') +
    '\r\n'
  );
}
