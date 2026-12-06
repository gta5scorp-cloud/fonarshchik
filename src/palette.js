// All colours of the game. Ramps go dark -> light.
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ramp = (...hs) => hs.map(hex);

export const RAMPS = {
  stone:   ramp('#151327', '#24203f', '#363259', '#4c4a7a', '#6a6c9f', '#9297c6', '#c0c6ea'),
  dirt:    ramp('#1e0e10', '#3a1a17', '#5a2b20', '#7c3f2a', '#a05a37', '#c47c4b', '#e3a56c'),
  grass:   ramp('#0b2a26', '#11503a', '#1b7d45', '#2fae4f', '#62d65a', '#b0f070'),
  moss:    ramp('#123028', '#1d5a44', '#2c8a5a', '#55b86a', '#94e07a'),
  brick:   ramp('#2a0d1d', '#4c1426', '#74202f', '#a03538', '#c95244', '#e8805a', '#ffb27d'),
  wood:    ramp('#22120f', '#3c2117', '#5c331e', '#7f4a27', '#a46532', '#c98744', '#ecb768'),
  roofA:   ramp('#0b1a2e', '#11304a', '#174d66', '#1f7182', '#2c9a96', '#55c4ad', '#9cebcf'), // teal
  roofB:   ramp('#1d0b2c', '#34124a', '#521c6b', '#74298c', '#9a3fa8', '#c266c2', '#e9a2e0'), // plum
  roofC:   ramp('#2d0c0c', '#511612', '#7c2414', '#a83a17', '#d05a1e', '#f0853a', '#ffbd6e'), // rust
  cobble:  ramp('#1a1528', '#2c2540', '#433a5c', '#5e5479', '#7f7598', '#a69dbc', '#d0c8e2'),
  // background walls (darker, lower contrast)
  wStone:  ramp('#0c0a18', '#141126', '#1c1835', '#262145', '#302a55'),
  wDirt:   ramp('#130809', '#1f0e0e', '#2c1513', '#3a1d18', '#48251e'),
  wPlank:  ramp('#160b0c', '#251412', '#361e18', '#47291f', '#583427'),
  wBrick:  ramp('#1c0a14', '#2e101c', '#431824', '#58212c', '#6e2b33'),
  wTimber: ramp('#140b0a', '#22130f', '#331d15', '#44281b', '#563322'),
  plasterA: ramp('#173b3d', '#22565a', '#307473', '#43928a', '#5daf9e', '#83ccb5'), // mint
  plasterB: ramp('#4a2333', '#683245', '#8a4655', '#ab5f63', '#c97c71', '#e4a184'), // peach-rose
  bone:    ramp('#1c1612', '#3a2e26', '#5e4d3e', '#86715a', '#ab977a', '#cfbf9f', '#efe4c8'),
  plank:   ramp('#1e0f0a', '#3a1d12', '#5a2f1a', '#7c4524', '#9e5e30', '#c07d44'),
  wCrypt:  ramp('#0b0a14', '#14121f', '#1e1a2c', '#28233a', '#332c48'),
  water:   ramp('#06142a', '#0a2a4a', '#0f4466', '#17658a', '#2a8fb0', '#5cc4d8', '#b0f0f4'),
  slate:   ramp('#0c0f1e', '#161c33', '#212b4a', '#2f3d63', '#41547e', '#5d74a0', '#8aa2c8'),
  copper:  ramp('#0b2420', '#123a33', '#1b5a4b', '#277a5e', '#3aa07a', '#62c79a', '#a8f0c8'), // verdigris
  thorn:   ramp('#12061a', '#25092c', '#3d1240', '#5a1d55', '#83306e', '#c04d8e', '#ff8ac0'),
  web:     ramp('#3a3450', '#5c5678', '#8a84a8', '#b8b2d4', '#e8e4f8'),
  wAttic:  ramp('#100a10', '#1b1118', '#281a20', '#352329', '#432d31'),
  plasterC: ramp('#2a2150', '#3b3170', '#52478f', '#6c62aa', '#8a82c2', '#aea8da'), // lavender
  brass:   ramp('#1e1008', '#3a2210', '#5e3a16', '#8a5a1e', '#b8822c', '#e0b048', '#fff0a0'),
  ghost:   ramp('#2a3a6a', '#3e5a90', '#5a86b8', '#82b8dc', '#b4e4f4', '#e8fcff'),
  crystal: ramp('#141040', '#22207a', '#2e4ab0', '#3a86d0', '#5cc8e8', '#a8f0f8', '#f0ffff'),
  wGeode:  ramp('#0c0818', '#151026', '#1e1634', '#2a1e46', '#382858'),
  marble:  ramp('#3a3450', '#5a5474', '#7e7896', '#a49ebc', '#c8c4dc', '#e8e6f4', '#ffffff'),
  wMarble: ramp('#1c1a2c', '#28263c', '#36334e', '#454262', '#555274'),
  wGear:   ramp('#150e18', '#231620', '#32212b', '#432d36', '#563b42'),
};

export const LANTERN_RGB = {
  amber: [255, 179, 71],
  cyan: [79, 227, 208],
  pink: [255, 111, 181],
  lime: [182, 255, 92],
};

export const WINDOW_HUES = [
  ramp('#7a3a10', '#c86a1c', '#ffa23a', '#ffd36a', '#fff0b0'), // warm
  ramp('#123f5a', '#1d7a9a', '#3ab8cf', '#7fe6ea', '#d0fff8'), // cyan
  ramp('#5a1a4a', '#9a2e7a', '#d855a8', '#ff8fd0', '#ffd0ee'), // pink
  ramp('#3a4a10', '#6a8a1c', '#a8cc3a', '#d8f070', '#f4ffc0'), // lime
];
export const WINDOW_LIGHT = [[255, 190, 90], [90, 220, 230], [255, 120, 200], [190, 240, 90]];

export const FLOWER_COLORS = ['#ff5f8f', '#ffd84a', '#6fd8ff', '#c07bff', '#ff8a3a'].map(hex);
export const MUSHROOM_HUES = [
  ramp('#103a4a', '#1d7a8a', '#3ad0d8', '#a0fff8'),
  ramp('#3a104a', '#7a1d9a', '#c03ae0', '#f0a0ff'),
  ramp('#2a4a10', '#4a8a1d', '#8ae03a', '#e0ffa0'),
];
export const MUSHROOM_LIGHT = [[60, 220, 230], [200, 80, 255], [140, 240, 70]];

export const AMBIENT = [0.16, 0.13, 0.30]; // night ambient light (bluish violet)
export const AMBIENT_DEEP = [0.15, 0.12, 0.25]; // underground: dark, but shapes stay readable
export { hex };
