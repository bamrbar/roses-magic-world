// Board layout: turns the shared game data into tile positions.
// Pure math, no three.js, so it can be tested in Node and mirrored in Luau.
//
// The main road is drawn with "turtle" steps: each segment says how many
// tiles to walk and how many degrees to turn while walking them. This keeps
// tile numbers exactly where the design wants them (forks, rivers, etc.).

export function buildBoard(data) {
  const L = data.layout;
  const step = L.tileSpacing;
  const nodes = [];
  const byId = new Map();

  // ---- main road ----
  let x = L.start[0], z = L.start[1];
  let heading = (L.startHeading * Math.PI) / 180;
  const mainPos = [[x, z, heading]];
  for (const [count, turnDeg] of L.segments) {
    const dTurn = ((turnDeg * Math.PI) / 180) / count;
    for (let i = 0; i < count; i++) {
      // turn half before and half after the step for smooth arcs
      heading += dTurn / 2;
      x += Math.cos(heading) * step;
      z += Math.sin(heading) * step;
      heading += dTurn / 2;
      mainPos.push([x, z, heading]);
    }
  }
  const last = data.board.mainLength; // 100
  if (mainPos.length !== last + 1) {
    throw new Error(`layout makes ${mainPos.length - 1} steps, need ${last}`);
  }

  const tileInfo = data.board.tiles; // { "7": {kind:"hazard", hazard:"bobcat"}, ... }
  for (let i = 0; i <= last; i++) {
    const info = tileInfo[String(i)] || {};
    let kind = info.kind || 'plain';
    if (i === 0) kind = 'start';
    if (i === last) kind = 'finish';
    const n = {
      id: String(i),
      label: String(i),
      branch: 'main',
      index: i,
      progress: i,
      kind,
      ...info,
      kind,
      x: mainPos[i][0],
      z: mainPos[i][1],
      heading: mainPos[i][2],
      next: [],
      prev: i > 0 ? String(i - 1) : null,
    };
    nodes.push(n);
    byId.set(n.id, n);
  }
  for (let i = 0; i < last; i++) byId.get(String(i)).next.push(String(i + 1));

  // ---- shortcut branches ----
  for (const f of data.board.forks) {
    const a = byId.get(String(f.from));
    const b = byId.get(String(f.to));
    a.kind = 'fork';
    a.fork = f.id;
    const count = f.tiles.length;
    // straight chord from fork to rejoin, bowed slightly outward
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const nx = -dz / len, nz = dx / len;
    let prevId = a.id;
    for (let k = 0; k < count; k++) {
      const t = (k + 1) / (count + 1);
      const bow = Math.sin(t * Math.PI) * (f.bow || 0);
      const info = f.tiles[k] || {};
      const id = `${f.id}${k + 1}`;
      const n = {
        id,
        label: id,
        branch: f.id,
        index: k + 1,
        progress: f.from + ((f.to - f.from) * (k + 1)) / (count + 1),
        ...info,
        kind: info.kind || 'plain',
        x: a.x + dx * t + nx * bow,
        z: a.z + dz * t + nz * bow,
        heading: Math.atan2(dz, dx),
        next: [],
        prev: prevId,
      };
      nodes.push(n);
      byId.set(id, n);
      byId.get(prevId).next.push(id);
      prevId = id;
    }
    byId.get(prevId).next.push(b.id);
    // main road is always next[0], shortcut next[1]
  }

  return { nodes, byId, finishId: String(last), startId: '0' };
}

// Smallest distance between any two tiles that are not neighbours.
export function layoutReport(board) {
  const { nodes, byId } = board;
  let worst = Infinity, pair = null;
  const near = (a, b) => a.next.includes(b.id) || b.next.includes(a.id);
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      if (near(a, b)) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < worst) { worst = d; pair = [a.id, b.id]; }
    }
  }
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x);
    minZ = Math.min(minZ, n.z); maxZ = Math.max(maxZ, n.z);
  }
  const gaps = [];
  for (const n of nodes) for (const id of n.next) {
    const m = byId.get(id);
    gaps.push(Math.hypot(n.x - m.x, n.z - m.z));
  }
  return { worst, pair, bounds: [minX, maxX, minZ, maxZ], maxGap: Math.max(...gaps), minGap: Math.min(...gaps) };
}
