/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  // Reposiciona o indicador de dev do Next.js para o canto superior esquerdo,
  // longe do bottom-nav mobile e dos botões de ação do PDV.
  // Em produção (npm run build + start) este bloco não tem efeito.
  devIndicators: {
    position: "top-left",
  },
};

module.exports = nextConfig;
