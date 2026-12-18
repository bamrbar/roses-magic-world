--!strict
-- Board layout: turns the shared game data into tile positions.
-- Mirror of web/src/layout.js, so both games put every tile in the same place.

export type Node = {
	id: string,
	label: string,
	branch: string,
	index: number,
	progress: number,
	kind: string,
	item: string?,
	hazard: string?,
	zone: string?,
	fork: string?,
	x: number,
	z: number,
	heading: number,
	next: { string },
	prev: string?,
}

export type Board = {
	nodes: { Node },
	byId: { [string]: Node },
	finishId: string,
	startId: string,
}

local Layout = {}

local function copyInfo(n: any, info: any)
	for k, v in info do
		n[k] = v
	end
end

function Layout.build(data: any): Board
	local L = data.layout
	local step = L.tileSpacing
	local nodes: { Node } = {}
	local byId: { [string]: Node } = {}

	local x, z = L.start[1], L.start[2]
	local heading = math.rad(L.startHeading)
	local mainPos = { { x, z, heading } }
	for _, seg in L.segments do
		local count, turnDeg = seg[1], seg[2]
		local dTurn = math.rad(turnDeg) / count
		for _ = 1, count do
			heading += dTurn / 2
			x += math.cos(heading) * step
			z += math.sin(heading) * step
			heading += dTurn / 2
			table.insert(mainPos, { x, z, heading })
		end
	end
	local last = data.board.mainLength
	assert(#mainPos == last + 1, `layout makes {#mainPos - 1} steps, need {last}`)

	local tileInfo = data.board.tiles
	for i = 0, last do
		local info = tileInfo[tostring(i)] or {}
		local kind = info.kind or "plain"
		if i == 0 then
			kind = "start"
		end
		if i == last then
			kind = "finish"
		end
		local p = mainPos[i + 1]
		local n: any = {
			id = tostring(i),
			label = tostring(i),
			branch = "main",
			index = i,
			progress = i,
		}
		copyInfo(n, info)
		n.kind = kind
		n.x, n.z, n.heading = p[1], p[2], p[3]
		n.next = {}
		n.prev = if i > 0 then tostring(i - 1) else nil
		table.insert(nodes, n)
		byId[n.id] = n
	end
	for i = 0, last - 1 do
		table.insert(byId[tostring(i)].next, tostring(i + 1))
	end

	for _, f in data.board.forks do
		local a = byId[tostring(f.from)]
		local b = byId[tostring(f.to)]
		a.kind = "fork"
		a.fork = f.id
		local count = #f.tiles
		local dx, dz = b.x - a.x, b.z - a.z
		local len = math.sqrt(dx * dx + dz * dz)
		local nx, nz = -dz / len, dx / len
		local prevId = a.id
		for k = 1, count do
			local t = k / (count + 1)
			local bow = math.sin(t * math.pi) * (f.bow or 0)
			local info = f.tiles[k] or {}
			local id = f.id .. tostring(k)
			local n: any = {
				id = id,
				label = id,
				branch = f.id,
				index = k,
				progress = f.from + (f.to - f.from) * k / (count + 1),
			}
			copyInfo(n, info)
			n.kind = info.kind or "plain"
			n.x = a.x + dx * t + nx * bow
			n.z = a.z + dz * t + nz * bow
			n.heading = math.atan2(dz, dx)
			n.next = {}
			n.prev = prevId
			table.insert(nodes, n)
			byId[id] = n
			table.insert(byId[prevId].next, id)
			prevId = id
		end
		table.insert(byId[prevId].next, b.id)
	end

	return { nodes = nodes, byId = byId, finishId = tostring(last), startId = "0" }
end

return Layout
