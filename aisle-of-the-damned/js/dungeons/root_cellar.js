// dun_root_cellar: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
export default {
  style: 'mixed',
  pit: {
    kind: 'brine',
    bridges: [
      'solid'
    ],
    pools: 0.4
  },
  surface: {
    kind: 'mud',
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
