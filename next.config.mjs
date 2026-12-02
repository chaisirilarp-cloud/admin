/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: `${process.env.MAX_UPLOAD_MB || 20}mb` },
  },
  serverExternalPackages: ['@prisma/client', 'bcryptjs'],
};
export default nextConfig;
