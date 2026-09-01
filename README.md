# Gaiguer 3D

Aplicação para organizar produtos, consignações, locais parceiros e orçamentos do ateliê.

## Desenvolvimento

```bash
npm install
cp .env.example .env.local
npm run dev
```

Sem variáveis do Firebase, a aplicação funciona em modo de demonstração (os dados somem ao recarregar). Para persistência:

1. Crie um projeto no Firebase.
2. Habilite Google em **Authentication > Sign-in method**.
3. Crie o banco Firestore.
4. Preencha `.env.local` usando `.env.example`.
5. Publique as regras de [`firestore.rules`](./firestore.rules).

Na Vercel, cadastre as mesmas variáveis de ambiente antes do deploy.

### Login Google na Vercel

1. Em **Firebase Console > Authentication > Sign-in method**, habilite o Google.
2. Em **Authentication > Settings > Authorized domains**, adicione o domínio de produção da Vercel (por exemplo, `seu-app.vercel.app`) e qualquer domínio próprio usado pelo app.
3. Em **Vercel > Project > Settings > Environment Variables**, copie todas as variáveis da `.env.example` para Production e Preview e faça um novo deploy. Variáveis `NEXT_PUBLIC_*` são incorporadas durante o build.
4. Configure `NEXT_PUBLIC_FIREBASE_ADMIN_EMAILS` com os e-mails administradores separados por vírgula. Contas não listadas recebem o perfil **Editor**.

Se o login falhar, a tela agora mostra o código do Firebase e instruções específicas para domínio não autorizado, provider desabilitado, chave inválida ou erro de rede.




vamo la
TO DO LIST
1) cadastrar produtos
2) cadastrar consignados
3) cadastrar preços
4) testar sistema
5) colocar tipos de usuarios disponiveis (Editor e administrador)
6) popup de javascript pra deletar produtos nao
7) melhroar UI dos combobox
