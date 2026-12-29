// A stable URL id selects one baked skin before contact sampling and cloning.
export const runners = [
  { id: 'breakwater', name: 'Breakwater', gender: 'Male', color: '#ff9864' },
  { id: 'mira', name: 'Mira', gender: 'Female', color: '#61dfc8' },
  { id: 'arlo', name: 'Arlo', gender: 'Male', color: '#ff8f7a' },
  { id: 'hana', name: 'Hana', gender: 'Female', color: '#d8abff' },
  { id: 'tomas', name: 'Tomas', gender: 'Male', color: '#c8f25a' },
  { id: 'vega', name: 'Vega', gender: 'Female', color: '#ff927b' },
  { id: 'otis', name: 'Otis', gender: 'Male', color: '#b2d297' },
  { id: 'nia', name: 'Nia', gender: 'Female', color: '#ffe794' },
  { id: 'sami', name: 'Sami', gender: 'Male', color: '#62c6d6' },
  { id: 'cleo', name: 'Cleo', gender: 'Female', color: '#f3ba78' },
  { id: 'dax', name: 'Dax', gender: 'Male', color: '#b7a2eb' },
  { id: 'inez', name: 'Inez', gender: 'Female', color: '#f58797' },
  { id: 'odell', name: 'Odell', gender: 'Male', color: '#ffc44d' },
  { id: 'lux', name: 'Lux', gender: 'Female', color: '#75ecd8' },
  { id: 'bram', name: 'Bram', gender: 'Male', color: '#e9b481' },
  { id: 'mei', name: 'Mei', gender: 'Female', color: '#acd5ff' },
  { id: 'rafi', name: 'Rafi', gender: 'Male', color: '#ff996b' },
  { id: 'pippa', name: 'Pippa', gender: 'Female', color: '#b1eb98' },
  { id: 'cole', name: 'Cole', gender: 'Male', color: '#f6d48c' },
  { id: 'aya', name: 'Aya', gender: 'Female', color: '#fea1cb' },
  { id: 'hugo', name: 'Hugo', gender: 'Male', color: '#94c0f6' },
  { id: 'zuri', name: 'Zuri', gender: 'Female', color: '#ecbe60' },
  { id: 'kai', name: 'Kai', gender: 'Male', color: '#89e4fb' },
  { id: 'tess', name: 'Tess', gender: 'Female', color: '#9ae1dc' },
  { id: 'ash', name: 'Ash', gender: 'Male', color: '#a7b6da' },
  { id: 'banana', name: 'Banana Joe', theme: 'Banana boxer', color: '#82e5ce' },
  { id: 'hotdog', name: 'Frank', theme: 'Hot dog', color: '#ffd376' },
  { id: 'sundae', name: 'Sundae', theme: 'Ice cream', color: '#ff99bc' },
  { id: 'prickles', name: 'Prickles', theme: 'Cactus', color: '#ffb78b' },
  { id: 'kernel', name: 'Kernel', theme: 'Popcorn', color: '#8acfef' },
  { id: 'rewind', name: 'Rewind', theme: 'Tube TV', color: '#ffbb76' },
  { id: 'ribbit', name: 'Ribbit', theme: 'Rain frog', color: '#9ad9fd' },
  { id: 'pizza', name: 'Slice', theme: 'Pizza', color: '#9aeaa9' },
  { id: 'orbit', name: 'Orbit', theme: 'Ringed planet', color: '#b1a6fe' },
  { id: 'mochi', name: 'Mochi', theme: 'Panda sushi', color: '#ff9673' },
  { id: 'snaps', name: 'Snaps', theme: 'Croc rocker', color: '#ffc75c' },
  { id: 'fizz', name: 'Fizz', theme: 'Soda can', color: '#8af9d8' },
  { id: 'duster', name: 'Duster', theme: 'Moon moth', color: '#72c7ec' },
  { id: 'yolk', name: 'Yolk', theme: 'Egg knight', color: '#ffbd83' },
  { id: 'bubbles', name: 'Bubbles', theme: 'Pufferfish', color: '#6bdfec' },
  { id: 'radar', name: 'Radar', theme: 'Vampire bat', color: '#fa93bc' },
  { id: 'splash', name: 'Splash', theme: 'Lifeguard duck', color: '#61d9ea' },
  { id: 'shiitake', name: 'Shiitake', theme: 'Mushroom', color: '#b0e6ac' },
  { id: 'bolt', name: 'Bolt', theme: 'Storm cloud', color: '#ffb868' },
  { id: 'bonbon', name: 'Bonbon', theme: 'Piñata', color: '#a6beff' }
];

export function runnerFor(id) {
  return runners.find(runner => runner.id === id) ?? runners[0];
}

// Default for offline contact and clearance tests.
export const runnerFile = runners[0].id + '.glb';
