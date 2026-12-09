import { Chat } from "@/components/chat/chat";
import { Header } from "@/components/header";
import { MapPlaceholder } from "@/components/map-placeholder";

export default function Home() {
  return (
    <div className="flex h-full flex-col">
      <Header />
      <main className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[420px_1fr]">
        <Chat />
        <MapPlaceholder />
      </main>
    </div>
  );
}
