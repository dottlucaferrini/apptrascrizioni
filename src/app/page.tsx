import Image from "next/image";
import { Transcriber } from "./transcriber";

export default function Home() {
  return (
    <main className="page">
      <header className="header">
        <Image src="/logo-fiscolab-studio.svg" alt="Fiscolab Studio" width={192} height={35} loading="eager" unoptimized />
        <h1>Trascrizione audio</h1>
      </header>
      <Transcriber />
    </main>
  );
}
