// dun_bone_pantry: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
export default {
  style: 'built',
  pit: {
    kind: 'grave',
    bridges: [
      'solid'
    ],
    pools: 0
  },
  surface: {
    kind: 'bones',
    share: 0.2
  },
  lights: {
    name: 'lamp',
    every: 9,
    y: 2.3,
    colors: [
      '#ffb060'
    ]
  },
  props: [
    {
      name: 'boulder',
      r: 0.6,
      where: 'wall',
      per: 1.4
    }
  ]
};
