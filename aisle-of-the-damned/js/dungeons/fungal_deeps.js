// dun_fungal_deeps: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
export default {
  style: 'cave',
  pit: {
    kind: 'spore',
    bridges: [
      'solid',
      'solid'
    ],
    pools: 0.35
  },
  surface: {
    kind: 'spores',
    share: 0.18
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
