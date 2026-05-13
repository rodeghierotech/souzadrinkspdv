/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["better-sqlite3"],

  // Move o indicador do Next no modo dev
  devIndicators: {
    position: "top-left",
  },

  // Ignora ESLint durante build
  eslint: {
    ignoreDuringBuilds: true,
  },
};

module.exports = nextConfig;