# MemeWars Online

## Rodar no computador
Instale o Node.js 18+, abra esta pasta no terminal e rode `npm install` e `npm start`.
Acesse http://localhost:3000. Na mesma rede Wi‑Fi, o segundo jogador usa http://IP-DO-SEU-PC:3000.

## Colocar na internet (Render)
1. Envie esta pasta para um repositório no GitHub (com `public/`, `server.js` e `package.json`).
2. Em render.com: New > Web Service > escolha o repositório.
3. Runtime: Node. Build Command: `npm install`. Start Command: `npm start`. Crie o serviço.
4. Compartilhe o endereço https://….onrender.com. O jogo usa wss:// automaticamente.

Railway funciona da mesma forma. Em uma VPS, rode `npm install && npm start` atrás de um proxy HTTPS (ex.: `caddy reverse-proxy --from seudominio.com --to :3000`).
Use **uma única instância**: as salas ficam na memória e somem se o servidor reiniciar. Planos gratuitos podem suspender o servidor quando ocioso.

## Como jogar
Menu > 🌐 Multiplayer > criar sala (pública ou privada) ou entrar pela lista/código. O anfitrião inicia com 2 a 16 jogadores.
Vence o último vivo; após 5 minutos, o desempate é por vivos, eliminações e vida. Quem cai tem 30 s para voltar.
