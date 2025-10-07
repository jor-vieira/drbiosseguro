// Configuração do jogo (pixel art nítida)
const config = {
  type: Phaser.AUTO,
  width: 800,
  height: 600,
  physics: { default: 'arcade', arcade: { gravity: { y: 600 }, debug: false } },
  scene: [MainScene],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { pixelArt: true, antialias: false }
};
new Phaser.Game(config);

// ===== CENA PRINCIPAL =====
function MainScene(){ Phaser.Scene.call(this, { key:'MainScene' }); }
MainScene.prototype = Object.create(Phaser.Scene.prototype);
MainScene.prototype.constructor = MainScene;

MainScene.prototype.preload = function () {
  // ✅ Assets
  this.load.image('background', 'assets/fundo_clinica_1.png');
  this.load.image('virus', 'assets/virus.png');

  // Colecionáveis
  this.load.image('mascara', 'assets/mascara.png');
  this.load.image('luvas',   'assets/luvas.png');
  this.load.image('oculos',  'assets/oculos.png');
  this.load.image('sapato',  'assets/sapato.png');
  this.load.image('jaleco',  'assets/jaleco.png');
  this.load.image('touca',   'assets/touca.png');

  // Porta
  this.load.image('porta',   'assets/porta.png');

  // Logo e subtítulo (tamanhos originais)
  this.load.image('titulo',    'assets/titulo.png');

  // Plataformas
  this.load.image('ground', 'https://labs.phaser.io/assets/sprites/platform.png');

  // Spritesheet do dentista
  this.load.spritesheet('dentista', 'assets/dentista.png', {
    frameWidth: 64,
    frameHeight: 64
  });
};

MainScene.prototype.create = function () {
  // Fundo
  this.add.image(400, 300, 'background');

  // ===== Logo no topo (tamanho original) =====
  this.add.image(400, 50, 'titulo').setOrigin(0.5, 0);

  this.score = 0;
  this.gameOver = false;
  this.victory  = false;

  // Estado de coleta
  this.totalItems = 6;
  this.collectedItems = 0;
  this.allItemsCollected = false;

  // ===== Plataformas (ajustadas para facilitar subida no mobile) =====
  this.platforms = this.physics.add.staticGroup();
  // Chão
  this.platforms.create(400, 584, 'ground').setScale(2).refreshBody();
  // 1ª plataforma elevada: mais baixa que antes (antes 450 → agora 500)
  this.platforms.create(600, 500, 'ground');
  // 2ª plataforma elevada: um pouco mais alta para abrir espaço (antes 330 → 320)
  this.platforms.create(100, 320, 'ground');
  // 3ª plataforma elevada: um pouco mais alta também (antes 250 → 230)
  this.platforms.create(750, 230, 'ground');

  // Jogador
  this.player = this.physics.add.sprite(100, 450, 'dentista', 0);
  this.player.setBounce(0.05).setCollideWorldBounds(true);
  this.physics.add.collider(this.player, this.platforms);

  // Hitbox
  this.player.body.setSize(36, 56, true);
  this.player.setOffset((64-36)/2, 64-56);

  // Animações
  this.anims.create({ key: 'idle',     frames: [{ key:'dentista', frame:0 }], frameRate: 1, repeat:-1 });
  this.anims.create({ key: 'walk',     frames: this.anims.generateFrameNumbers('dentista', { start:1, end:2 }), frameRate: 8, repeat:-1 });
  this.anims.create({ key: 'crouch',   frames: [{ key:'dentista', frame:3 }], frameRate: 1 });
  this.anims.create({ key: 'jump',     frames: [{ key:'dentista', frame:4 }], frameRate: 1 });
  this.anims.create({ key: 'victory',  frames: [{ key:'dentista', frame:5 }], frameRate: 1 });
  this.anims.create({ key: 'gameover', frames: [{ key:'dentista', frame:6 }], frameRate: 1 });

  this.cursors = this.input.keyboard.createCursorKeys();

  // Itens
  const itemData = [
    { key:'mascara', x:160, y:280 },
    { key:'luvas',   x:740, y:210 },
    { key:'oculos',  x:520, y:420 },
    { key:'sapato',  x:80,  y:300 },
    { key:'jaleco',  x:660, y:120 },
    { key:'touca',   x:300, y:220 }
  ];
  this.items = this.physics.add.staticGroup();
  itemData.forEach(d => this.items.create(d.x, d.y, d.key).setScale(1).refreshBody());
  this.physics.add.overlap(this.player, this.items, this.collectItem, null, this);

  // Vírus
  this.viruses = this.physics.add.group();
  spawnVirus(this, 500, 100);
  spawnVirus(this, 250, 200);
  spawnVirus(this, 700, 400);
  this.physics.add.collider(this.viruses, this.platforms);
  this.physics.add.collider(this.player, this.viruses, this.handleVirusCollision, null, this);

  // Porta (spawn após pegar todos os itens)
  this.doorSpawnPos = { x: 760, y: 190 };
  this.exitDoor = null;

  // HUD
  this.itemsText   = this.add.text(16, 80, `Itens: 0/${this.totalItems}`, { fontSize:'24px', fill:'#000' });
  this.statusText  = this.add.text(16, 110, `Objetivo: pegue os 6 itens de proteção obrigatórios.`, { fontSize:'18px', fill:'#000' });

  // Texto central para mensagens (sem quadro preto agora)
  this.restartText = this.add.text(400, 300, '', { fontSize:'28px', fill:'#f00', fontStyle:'bold' }).setOrigin(0.5);

  // ===== CONTROLES TOUCH (5 botões: esquerda, direita, cima, baixo, restart) =====
  this.mobileControls = { left:false, right:false, up:false, down:false };

  const mkBtn = (x, y, w, h, label) => {
    const g = this.add.container(x, y).setScrollFactor(0).setDepth(1000);
    const pad = this.add.rectangle(0, 0, w, h, 0x000000, 0.25).setInteractive({ useHandCursor:true });
    const txt = this.add.text(0, 0, label, { fontSize:'20px', color:'#ffffff', fontStyle:'bold' }).setOrigin(0.5);
    g.add([pad, txt]);
    return { pad };
  };

  // Esquerda / Direita (canto inferior esquerdo)
  const btnLeft  = mkBtn(80, 540, 90, 90, '◀');
  const btnRight = mkBtn(180, 540, 90, 90, '▶');

  // Pulo / Agachar (canto inferior direito)
  const btnUp    = mkBtn(720, 520, 90, 90, '▲');
  const btnDown  = mkBtn(720, 600-10, 90, 90, '▼');

  // Botão Restart (topo direito)
  const btnRestart = mkBtn(740, 60, 70, 50, 'R');

  btnLeft.pad.on('pointerdown', ()=> this.mobileControls.left = true);
  btnLeft.pad.on('pointerup',   ()=> this.mobileControls.left = false);
  btnLeft.pad.on('pointerout',  ()=> this.mobileControls.left = false);

  btnRight.pad.on('pointerdown', ()=> this.mobileControls.right = true);
  btnRight.pad.on('pointerup',   ()=> this.mobileControls.right = false);
  btnRight.pad.on('pointerout',  ()=> this.mobileControls.right = false);

  btnUp.pad.on('pointerdown', ()=> this.mobileControls.up = true);
  btnUp.pad.on('pointerup',   ()=> this.mobileControls.up = false);
  btnUp.pad.on('pointerout',  ()=> this.mobileControls.up = false);

  btnDown.pad.on('pointerdown', ()=> this.mobileControls.down = true);
  btnDown.pad.on('pointerup',   ()=> this.mobileControls.down = false);
  btnDown.pad.on('pointerout',  ()=> this.mobileControls.down = false);

  btnRestart.pad.on('pointerdown', ()=> this.scene.restart());

  // Reinício por teclado
  this.input.keyboard.on('keydown-R', ()=>{ if (this.gameOver || this.victory) this.scene.restart(); });
};

MainScene.prototype.update = function () {
  if (this.gameOver || this.victory) return;
  const onGround = this.player.body.blocked.down || this.player.body.touching.down;

  const left  = this.cursors.left.isDown  || this.mobileControls.left;
  const right = this.cursors.right.isDown || this.mobileControls.right;
  const up    = this.cursors.up.isDown    || this.mobileControls.up;
  const down  = this.cursors.down.isDown  || this.mobileControls.down;

  if (left) {
    this.player.setVelocityX(-160);
    this.player.flipX = true;
    if (onGround && !down) this.player.anims.play('walk', true);
  }
  else if (right) {
    this.player.setVelocityX(160);
    this.player.flipX = false;
    if (onGround && !down) this.player.anims.play('walk', true);
  }
  else {
    this.player.setVelocityX(0);
    if (onGround && !down) this.player.anims.play('idle', true);
  }

  if (down && onGround) {
    this.player.setVelocityX(0);
    this.player.anims.play('crouch', true);
  }

  if (up && onGround) {
    this.player.setVelocityY(-750);
  }
  if (!onGround) this.player.anims.play('jump', true);
};

// ======== LÓGICAS AUXILIARES ========
MainScene.prototype.collectItem = function (player, item) {
  item.disableBody(true, true);
  this.collectedItems += 1;
  this.itemsText.setText(`Itens: ${this.collectedItems}/${this.totalItems}`);

  if (!this.allItemsCollected && this.collectedItems >= this.totalItems) {
    this.allItemsCollected = true;
    this.statusText.setText('Itens completos! Entre na porta.');
    this.spawnDoor();
  }
};

// Game Over (sem retângulo preto)
MainScene.prototype.handleVirusCollision = function (player, virus) {
  if (this.gameOver || this.victory) return;

  const stomp =
    this.allItemsCollected &&
    player.body.touching.down &&
    virus.body.touching.up;

  if (stomp) {
    virus.disableBody(true, true);
    player.setVelocityY(-520);
    return;
  }

  this.physics.pause();
  player.anims.play('gameover');
  this.restartText.setText('💀 Contaminado! — Pressione (R) para reiniciar').setOrigin(0.5);
  this.gameOver = true;
};

// Vitória (mensagem amarela com botão)
MainScene.prototype.spawnDoor = function () {
  if (this.exitDoor) return;
  this.exitDoor = this.physics.add.staticSprite(this.doorSpawnPos.x, this.doorSpawnPos.y, 'porta');
  this.exitDoor.setScale(1.2).refreshBody();

  this.physics.add.overlap(this.player, this.exitDoor, ()=>{
    if (this.gameOver || this.victory) return;

    this.victory = true;
    this.player.setVelocity(0,0);
    this.player.anims.play('victory');

    const winBox = this.add.rectangle(400, 300, 720, 200, 0xffff00, 1)
      .setOrigin(0.5).setDepth(2000);

    const winMsg = this.add.text(
      400, 260,
      "Parabéns você ajudou o Dr. Biosseguro a pegar\n" +
      "todos os itens de proteção obrigatórios.\n" +
      "Deseja jogar novamente?",
      { fontSize:'20px', color:'#000000', fontStyle:'bold', align:'center', wordWrap:{ width: 680 } }
    ).setOrigin(0.5).setDepth(2001);

    const btnBox = this.add.rectangle(400, 335, 240, 54, 0x000000, 1)
      .setOrigin(0.5).setInteractive().setDepth(2001);
    const btnText = this.add.text(400, 335, "Jogar novamente", {
      fontSize:'22px', color:'#ffff00', fontStyle:'bold'
    }).setOrigin(0.5).setDepth(2002);

    btnBox.on('pointerdown', ()=> this.scene.restart());

  }, null, this);
};

function spawnVirus(scene, x, y){
  const v = scene.viruses.create(x, y, 'virus');
  v.setBounce(1).setCollideWorldBounds(true).setVelocity(Phaser.Math.Between(-100,100), 20);
  return v;
}
