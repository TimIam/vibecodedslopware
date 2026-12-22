// dun_ember_warehouse: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
export default {
  style: 'built',
  pit: {
    kind: 'lava',
    bridges: [
      'solid',
      'solid'
    ],
    pools: 0.4
  },
  surface: {
    kind: 'embers',
    share: 0.15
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
