// dun_lost_and_found: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
export default {
  style: 'mixed',
  pit: {
    kind: 'void',
    bridges: [
      'solid',
      'clear'
    ],
    pools: 0.2
  },
  surface: {
    kind: 'lint',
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
