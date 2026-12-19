-- Music and sound effects, played on this player's own speakers (2D).
-- All sounds are free, Roblox-licensed audio from the Creator Store
-- (APM Music and Pro Sound Effects).
local SoundService = game:GetService("SoundService")

local Sfx = {}

local IDS = {
	music = { 1841593944, 1841594035 }, -- Enchanted Kingdom, Mischievous Elves (APM Music)
	dice = 9114073627, -- dice rolling
	hop = 9120972444, -- soft whoosh, sped up
	lid = 9120887201, -- wooden thunk of the chest lid
	found = 1839881844, -- short happy jingle
	glass = 9114591515, -- potion bottle bursts
	swish = 9120972321, -- cane swing
	clang = 9119072660, -- swords clash
	win = 1836473422, -- victory fanfare
}

local VOLUME = { dice = 0.8, hop = 0.18, lid = 0.7, found = 0.55, glass = 0.45, swish = 0.7, clang = 0.6, win = 0.7 }
local SPEED = { hop = 1.6 }

local folder = Instance.new("Folder")
folder.Name = "RMWAudio"
local out = Instance.new("AudioDeviceOutput")
out.Parent = folder
folder.Parent = SoundService

local muted = false
local pools = {}

local function newPlayer(id: number, volume: number, speed: number?)
	local p = Instance.new("AudioPlayer")
	p.Asset = "rbxassetid://" .. id
	p.Volume = volume
	p.PlaybackSpeed = speed or 1
	p.Parent = folder
	local w = Instance.new("Wire")
	w.SourceInstance = p
	w.TargetInstance = out
	w.Parent = p
	return p
end

for key, id in IDS do
	if key ~= "music" then
		pools[key] = { i = 0 }
		for n = 1, 3 do
			pools[key][n] = newPlayer(id, VOLUME[key] or 0.6, SPEED[key])
		end
	end
end

-- background music: the tracks take turns, looping forever
local music = {}
for n, id in IDS.music do
	music[n] = newPlayer(id, 0.22)
end
local track = 1
local function playTrack()
	if muted then
		return
	end
	music[track].TimePosition = 0
	music[track]:Play()
end
for n, p in music do
	p.Ended:Connect(function()
		if n == track then
			track = track % #music + 1
			playTrack()
		end
	end)
end

function Sfx.startMusic()
	if not music[track].IsPlaying then
		playTrack()
	end
end

function Sfx.play(key: string)
	local pool = pools[key]
	if muted or not pool then
		return
	end
	pool.i = pool.i % 3 + 1
	local p = pool[pool.i]
	p:Stop()
	p.TimePosition = 0
	p:Play()
end

function Sfx.setMuted(m: boolean)
	muted = m
	if m then
		for _, p in music do
			p:Stop()
		end
	else
		playTrack()
	end
end

function Sfx.isMuted(): boolean
	return muted
end

return Sfx
