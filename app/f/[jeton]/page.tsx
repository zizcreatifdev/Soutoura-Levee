import Donateur from '@/components/Donateur';
export default async function Page({ params }: { params: Promise<{ jeton: string }> }) { const { jeton } = await params; return <Donateur jeton={jeton} />; }
