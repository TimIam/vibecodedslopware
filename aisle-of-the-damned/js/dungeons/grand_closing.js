// raid_grand_closing: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
export default {
  style: 'built',
  scale: 1.25,
  pit: {
    kind: 'atrium',
    bridges: [
      'solid',
      'solid'
    ],
    pools: 0
  },
  surface: {
    kind: 'wax',
    share: 0.25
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
