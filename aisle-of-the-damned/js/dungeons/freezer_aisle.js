// dun_freezer_aisle: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
export default {
  style: 'cave',
  pit: {
    kind: 'chasm',
    bridges: [
      'solid',
      'clear'
    ],
    pools: 0.25
  },
  surface: {
    kind: 'ice',
    share: 0.38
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
