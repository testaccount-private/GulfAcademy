class Physics {
  static updateBall(ball, delta) {
    ball.vel.y += this.GRAVITY * delta;
    ball.pos.x += ball.vel.x * delta;
    ball.pos.y += ball.vel.y * delta;
    ball.pos.z += ball.vel.z * delta;
    if (ball.pos.y <= this.BALL_RADIUS) {
      ball.pos.y = this.BALL_RADIUS;
      if (ball.vel.y < 0) ball.vel.y *= -0.35;
      ball.vel.x *= this.GROUND_FRICTION;
      ball.vel.z *= this.GROUND_FRICTION;
      if (Math.abs(ball.vel.x) < 0.05) ball.vel.x = 0;
      if (Math.abs(ball.vel.z) < 0.05) ball.vel.z = 0;
    }
    const speed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    if (speed > 1e-3) {
      const dragCoef = 1 - Math.min(0.99, 0.5 * delta * (speed / 10));
      ball.vel.x *= dragCoef;
      ball.vel.y *= dragCoef;
      ball.vel.z *= dragCoef;
    }
    const speedXZ = Math.hypot(ball.vel.x, ball.vel.z);
    if (speedXZ > this.MAX_BALL_SPEED) {
      const scale = this.MAX_BALL_SPEED / speedXZ;
      ball.vel.x *= scale;
      ball.vel.z *= scale;
    }
  }
  static updatePlayer(player, input, delta) {
    const MAX_SPEED = player.role === "GK" ? 5 : 10;
    if (input) {
      const moveDir = { x: 0, y: 0, z: 0 };
      if (input.up) moveDir.z -= 1;
      if (input.down) moveDir.z += 1;
      if (input.left) moveDir.x -= 1;
      if (input.right) moveDir.x += 1;
      const len = Math.hypot(moveDir.x, moveDir.z);
      if (len > 1e-3) {
        const scale = MAX_SPEED / len;
        player.vel.x = moveDir.x * scale;
        player.vel.z = moveDir.z * scale;
      } else {
        player.vel.x *= 0.85;
        player.vel.z *= 0.85;
      }
    }
    player.pos.x += player.vel.x * delta;
    player.pos.z += player.vel.z * delta;
    player.pos.x = Math.max(-48, Math.min(48, player.pos.x));
    player.pos.z = Math.max(-30, Math.min(30, player.pos.z));
  }
  static checkCollision(ball, player) {
    const dx = ball.pos.x - player.pos.x;
    const dz = ball.pos.z - player.pos.z;
    return dx * dx + dz * dz < 1.8 * 1.8;
  }
}
Physics.GRAVITY = -9.81;
Physics.BALL_DRAG = 0.98;
Physics.GROUND_FRICTION = 0.92;
Physics.BALL_RADIUS = 0.22;
Physics.MAX_BALL_SPEED = 35;
export {
  Physics
};
//# sourceMappingURL=physics.js.map
