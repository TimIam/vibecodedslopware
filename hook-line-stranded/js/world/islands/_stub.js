// Placeholder island so the game runs before the real builder lands.
import * as THREE from 'three';
export function stubIsland(ctx, radius = 34, color = 0xd9c28f) {
  const group = new THREE.Group();
  const heightAt = (x, z) => Math.max(-6, 1.6 - Math.pow(Math.hypot(x, z) / (radius * 0.72), 4) * 2.4);
  const g = new THREE.PlaneGeometry(radius * 3, radius * 3, 120, 120).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const land = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1 })); land.receiveShadow = true; group.add(land);
  const z0 = radius * 0.6, z1 = radius * 1.35, deck = { x: 0, z: (z0 + z1) / 2, w: 2.6, l: z1 - z0, yaw: 0, y: 1.1, surface: 'wood' };
  const planks = new THREE.Mesh(new THREE.BoxGeometry(deck.w, 0.2, deck.l), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }));
  planks.position.set(0, deck.y - 0.1, deck.z); planks.castShadow = planks.receiveShadow = true; group.add(planks);
  const stall = new THREE.Mesh(new THREE.BoxGeometry(3, 2.2, 1.4), new THREE.MeshStandardMaterial({ color: 0x9a4f3a }));
  return { group, heightAt, stall, deck, radius };
}
export function stubLocation(ctx, island) {
  const { group, heightAt, stall, deck, radius } = stubIsland(ctx, island.radius);
  const v = island.vendor; stall.position.set(v.x, heightAt(v.x, v.z) + 1.1, v.z); group.add(stall);
  return {
    group, heightAt, decks: [deck], colliders: [{ x: v.x, z: v.z, r: 1.4 }],
    spawn: { x: island.spawn.x, z: island.spawn.z, yaw: Math.PI },
    vendor: { x: v.x, z: v.z, yaw: Math.PI },
    mooring: { x: 3.2, z: radius * 1.3, yaw: 0 },
    interactables: [
      { id: 'vendor', pos: new THREE.Vector3(v.x, 0, v.z), radius: 3.6, label: `Talk to ${island.vendorName}`, action: () => ctx.events.emit('vendor:open') },
      { id: 'boat', pos: new THREE.Vector3(1.2, 0, radius * 1.3), radius: 3, label: 'Boat passage', action: () => ctx.events.emit('passage:open') },
    ],
  };
}
