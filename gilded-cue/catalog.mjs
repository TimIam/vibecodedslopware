export const genres=['Country','Western','Rock','Hip-hop','Jazz','Metal'];
const sets=[
['Copper County','Honky Tonk Hearts','Halfway to June','Railroad Rye','Backroad Letters','Lowland Gold','Two Step Sally','Porchlight Rain','Blue Ribbon','Whiskey Orchard'],
['Dust on the Mesa','Coyote Moon','Spur & Saddle','High Noon Shuffle','Canyon Echo','Rio Largo','Red Rock Waltz','The Last Outpost','Silver Spurs','Desert Crossing'],
['Burning Velvet','Side Street Static','Fire Escape','Chrome Sunset','Cherry Bombshell','Midnight Motor','Lucky Break','House Electric','Neon Freight','Last Exit'],
['Corner Pocket','Vinyl Weather','Night Bus','Uptown Drift','Pocket Change','Rooftop Cypher','Low End Theorycraft','Cold Brew','After the Rain','Streetlight Shuffle'],
['Midnight Velvet','The Blue Hour','Brass & Bourbon','Last Call Swing','Smoke Rings','Table for Two','Ivory Coastline','The Night Porter','Satin Steps','Sunday at One'],
['Iron Chapel','Furnace Crown','Shatterglass','Emberfall','Steel Tempest','Ashes of Orion','Gravestone Groove','Molten Veins','Blackwater Forge','The Final Bell']
];
export const songs=sets.flatMap((titles,g)=>titles.map((title,i)=>({id:g*10+i,title,genre:genres[g]})));
