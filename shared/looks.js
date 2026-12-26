// Who everybody is. Used by tools/toons.mjs to sculpt them and by src/face.js to draw their faces.
// head: half width, height, depth. fat: how round. tall: overall size.
export const LOOKS = {
  otis: { skin: '#8d5a3c', hair: '#e9e6df', head: [0.232, 0.222, 0.215], fat: 1.32, tall: 1, top: '#f2a51f', legs: '#4a3b8f', shoes: '#7a3b22', sole: '#f3e6c8', do: 'tufts', stache: 'walrus', tie: '#e5383b', buttons: '#fff3d6', nose: 1.35, brow: 1.5 },
  tracky: { skin: '#f0b48c', hair: '#f36f21', head: [0.2, 0.25, 0.2], fat: 0.86, tall: 1.09, top: '#7b3ff2', stripe: '#ffffff', legs: '#7b3ff2', legstripe: '#ffffff', shoes: '#ffffff', sole: '#ff4b8b', do: 'quiff', band: '#ffd23f', nose: 1.1, brow: 1 },
  denim: { skin: '#5d3a28', hair: '#20191c', head: [0.222, 0.23, 0.21], fat: 1, tall: 1.05, top: '#3f8fe0', shirt: '#fff4d9', legs: '#f0b429', shoes: '#e5383b', sole: '#ffffff', do: 'flattop', nose: 1.2, brow: 1.2, collar: '#2f6fb8' },
  argyle: { skin: '#f3bf9a', hair: '#c9ccd2', head: [0.225, 0.245, 0.215], fat: 1.12, tall: 0.95, top: '#2fa36b', hoops: '#ffe08a', legs: '#8a5a3a', shoes: '#4d2f22', sole: '#c89a63', do: 'sides', glasses: '#2b2430', stache: 'brush', nose: 1.7, brow: 1.8 },
  blue: { skin: '#e8a67c', hair: '#4b2e22', head: [0.23, 0.22, 0.215], fat: 1.08, tall: 0.96, top: '#1fa7e8', hood: '#1fa7e8', ears: '#ffd9e6', legs: '#2c4a7c', shoes: '#ffd23f', sole: '#ffffff', do: 'fringe', nose: 0.8, brow: 1, pocket: '#1788c4' },
  beanie: { skin: '#f2b591', hair: '#7a3b1d', head: [0.23, 0.235, 0.215], fat: 1.2, tall: 1.06, top: '#e5383b', hoops: '#2b2430', legs: '#3d6fa5', shoes: '#8a5a3a', sole: '#3a2a20', do: 'none', beanie: '#ffb703', pom: '#ffffff', beard: 1, nose: 1.3, brow: 1.5 },
  pinky: { skin: '#f6c3a4', hair: '#ff6fae', head: [0.235, 0.22, 0.215], fat: 0.95, tall: 0.95, top: '#ffffff', hoops: '#ff8fc0', bib: '#36b5a2', legs: '#36b5a2', shoes: '#ffd23f', sole: '#ffffff', do: 'spacebuns', nose: 0.65, brow: 0.8, lash: 1 },
  riot: { skin: '#e9b08a', hair: '#2a2140', streak: '#c04cfd', head: [0.225, 0.225, 0.21], fat: 0.88, tall: 1, top: '#2b2430', hoops: '#f7f3ea', legs: '#d81e5b', shoes: '#2b2430', sole: '#c04cfd', do: 'bob', nose: 0.7, brow: 1.1, lash: 1 },
  ginger: { skin: '#fbd3b6', hair: '#f3722c', head: [0.228, 0.222, 0.212], fat: 1.02, tall: 1.02, top: '#43aa4a', legs: '#f9c74f', shoes: '#7b3ff2', sole: '#ffffff', do: 'curls', freckles: 1, nose: 0.75, brow: 0.9, lash: 1, scarf: '#ff4d6d' },
  rose: { skin: '#d99a72', hair: '#dcd7e6', head: [0.228, 0.215, 0.212], fat: 1.28, tall: 0.88, top: '#9b5de5', legs: '#5a4a8a', skirt: '#f15bb5', shoes: '#ff9f1c', sole: '#fff3d6', do: 'topbun', glasses: '#e5383b', nose: 1, brow: 0.8, lash: 1, buttons: '#ffe08a' },
  hivis: { skin: '#a86b45', hair: '#33201a', head: [0.225, 0.228, 0.212], fat: 1.1, tall: 1, top: '#2f6fb8', vest: '#d8f21c', tape: '#ffffff', legs: '#ff7b1c', shoes: '#8a5a3a', sole: '#33261f', do: 'ponytail', hardhat: '#ffd000', nose: 0.9, brow: 1.1, lash: 1 },
  wellies: { skin: '#f1ad85', hair: '#f4e3b2', head: [0.24, 0.225, 0.22], fat: 1.24, tall: 0.97, top: '#ff8c42', bib: '#3a63b8', legs: '#3a63b8', shoes: '#2fa84f', boots: 1, sole: '#1d6b33', do: 'sides', straw: '#f6cf6b', ribbon: '#e5383b', stache: 'handlebar', nose: 1.5, brow: 1.4 },
};
/** Middle of the head above the head bone, before `tall`. */
export const HEAD_UP = 0.205;
