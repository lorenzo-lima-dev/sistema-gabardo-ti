import { motion } from "motion/react";
import { useHeader } from "@/contextos/Header";
import logo from "@/assets/128x128.png";
import logoDark from "@/assets/128x128Dark.png";

export default function CabecalhoPublico() {
  const { darkMode, alterarTema } = useHeader();

  return (
    <motion.header
      animate={{
        backgroundColor: darkMode ? "rgba(24, 24, 27, 0.95)" : "#fff2eb",
        color: darkMode ? "#ffffff" : "#000000",
        borderColor: darkMode ? "#27272a" : "#e4e4e7",
      }}
      className="fixed left-0 top-0 z-50 flex h-14 w-full items-center border-b px-4 shadow-sm backdrop-blur-md"
    >
      <img
        src={darkMode ? logoDark : logo}
        className="absolute left-1/2 h-18 w-auto -translate-x-1/2 select-none"
        alt="Gabardo"
      />
      <button
        type="button"
        onClick={alterarTema}
        aria-label={darkMode ? "Ativar tema claro" : "Ativar tema escuro"}
        aria-pressed={darkMode}
        className={`ml-auto flex h-7 w-12 items-center rounded-lg p-0.5 ${darkMode ? "bg-zinc-700" : "bg-zinc-400"}`}
      >
        <motion.span
          animate={{
            x: darkMode ? 20 : 0,
            backgroundColor: darkMode ? "#bcb8b8" : "#333333",
          }}
          transition={{ x: { type: "spring", stiffness: 500, damping: 30 } }}
          className="h-6 w-6 rounded-md"
        />
      </button>
    </motion.header>
  );
}
