// quests.js — the Lantern Vale story chain: five tasks that send the player
// across the whole map, on foot, on horseback and by boat.
export const QUESTS = [
  {
    id: 'elder',
    title: 'The Dimming',
    text: 'Speak with Elder Maren in Ember Village',
    target: { x: 2400, y: 1930, name: 'Elder Maren' },
  },
  {
    id: 'shards',
    title: 'Five Star Shards',
    text: 'Gather 5 star shards scattered across the vale',
    target: null, // nearest shard
  },
  {
    id: 'lighthouse',
    title: 'Oil for the Gull Light',
    text: 'Carry the shards to Keeper Bram at Gull Lighthouse',
    target: { x: 4720, y: 3150, name: 'Gull Lighthouse' },
  },
  {
    id: 'shrine',
    title: 'Ride to First Light',
    text: 'Ride north-west and light the Shrine of First Light',
    target: { x: 980, y: 560, name: 'Shrine of First Light' },
  },
  {
    id: 'beacon',
    title: 'Hold the Beacon',
    text: 'Defeat the 3 gloom slimes around the shrine',
    target: { x: 980, y: 560, name: 'Shrine of First Light' },
  },
  {
    id: 'done',
    title: 'Lantern Vale Shines Again',
    text: 'The vale is lit. Explore freely — every landmark is yours.',
    target: null,
  },
];

export const NPCS = [
  { name: 'Elder Maren', x: 2400, y: 1930, color: '#7a4a8c', hat: '#4c2c5c',
    lines: ['The great lanterns are dimming, child.', 'Five star shards fell across the vale last night.', 'Gather them, then take them to Bram at the lighthouse.'] },
  { name: 'Keeper Bram', x: 4650, y: 3220, color: '#31597d', hat: '#e8b13c',
    lines: ['Star shards! Just what the Gull Light needs.', 'Now ride to the Shrine of First Light, far north-west.', 'Light it, and the whole vale will glow again.'] },
  { name: 'Fisher Wren', x: 3180, y: 3060, color: '#2e7d6b', hat: '#d9c26a',
    lines: ['Take my boat if you like — the lake is quicker than the road.', 'Mind the gloom slimes near the old castle ruin.'] },
  { name: 'Miner Odo', x: 4550, y: 1560, color: '#8c5a3b', hat: '#5c5c5c',
    lines: ['Crystal Mine sparkles even at noon.', 'A shard landed by the oasis, if you are collecting.'] },
  { name: 'Herbalist Fern', x: 1150, y: 2960, color: '#4d7d46', hat: '#7db35c',
    lines: ['Firefly Grove glows after dark. Stay a while.', 'Press Shift to sprint — your stamina refills on its own.'] },
  { name: 'Bard Lio', x: 1750, y: 1610, color: '#a03d5a', hat: '#e8b13c',
    lines: ['I wrote a song about the windmill. It goes round and round.', 'Your horse, Biscuit, waits by the village well. Press E to ride.', 'The gold diamond on your compass always points at your task.'] },
];

// Star shards: one per biome corner, so the quest crosses the whole map.
export const SHARDS = [
  { x: 4400, y: 700, where: 'Mirage Oasis' },
  { x: 1150, y: 2750, where: 'Firefly Grove' },
  { x: 3050, y: 820, where: 'Castle Thorn Ruin' },
  { x: 3950, y: 3300, where: 'the south shore' },
  { x: 1500, y: 1150, where: 'the pine pass' },
];
