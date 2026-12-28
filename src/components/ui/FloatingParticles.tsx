import { motion } from "framer-motion";

const particles = Array.from({ length: 35 }, (_, i) => ({
  id: i,
  size: Math.random() * 6 + 3,
  x: Math.random() * 100,
  y: Math.random() * 100,
  duration: Math.random() * 20 + 15,
  delay: Math.random() * 5,
  color: i % 3 === 0 ? "accent" : i % 3 === 1 ? "highlight" : "purple",
}));

const orbits = Array.from({ length: 5 }, (_, i) => ({
  id: i,
  size: 150 + i * 80,
  duration: 30 + i * 10,
  delay: i * 2,
}));

export const FloatingParticles = ({ variant = "default" }: { variant?: "default" | "colorful" | "minimal" }) => {
  const particleColors = {
    accent: "bg-accent/30",
    highlight: "bg-highlight/25",
    purple: "bg-purple/20",
  };

  if (variant === "minimal") {
    return (
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {particles.slice(0, 15).map((particle) => (
          <motion.div
            key={particle.id}
            className={`absolute rounded-full ${particleColors[particle.color as keyof typeof particleColors]}`}
            style={{
              width: particle.size,
              height: particle.size,
              left: `${particle.x}%`,
              top: `${particle.y}%`,
            }}
            animate={{
              y: [0, -20, 0],
              opacity: [0.2, 0.5, 0.2],
            }}
            transition={{
              duration: particle.duration,
              repeat: Infinity,
              delay: particle.delay,
              ease: "easeInOut",
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* Orbital rings */}
      {variant === "colorful" && orbits.map((orbit) => (
        <motion.div
          key={`orbit-${orbit.id}`}
          className="absolute left-1/2 top-1/2 rounded-full border border-accent/10"
          style={{
            width: orbit.size,
            height: orbit.size,
            marginLeft: -orbit.size / 2,
            marginTop: -orbit.size / 2,
          }}
          animate={{ rotate: 360 }}
          transition={{
            duration: orbit.duration,
            repeat: Infinity,
            ease: "linear",
            delay: orbit.delay,
          }}
        >
          <motion.div
            className="absolute w-3 h-3 rounded-full bg-accent/50"
            style={{ top: -6, left: "50%", marginLeft: -6 }}
            animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 2, repeat: Infinity }}
          />
        </motion.div>
      ))}

      {/* Floating particles */}
      {particles.map((particle) => (
        <motion.div
          key={particle.id}
          className={`absolute rounded-full ${particleColors[particle.color as keyof typeof particleColors]} backdrop-blur-sm`}
          style={{
            width: particle.size,
            height: particle.size,
            left: `${particle.x}%`,
            top: `${particle.y}%`,
          }}
          animate={{
            y: [0, -40, 0],
            x: [0, 20, -20, 0],
            opacity: [0.2, 0.7, 0.2],
            scale: [1, 1.3, 1],
          }}
          transition={{
            duration: particle.duration,
            repeat: Infinity,
            delay: particle.delay,
            ease: "easeInOut",
          }}
        />
      ))}

      {/* Large gradient orbs */}
      <motion.div
        className="absolute w-96 h-96 rounded-full bg-gradient-to-br from-accent/10 to-transparent blur-3xl"
        style={{ top: '10%', left: '20%' }}
        animate={{
          scale: [1, 1.2, 1],
          opacity: [0.3, 0.5, 0.3],
          x: [0, 50, 0],
          y: [0, 30, 0],
        }}
        transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute w-80 h-80 rounded-full bg-gradient-to-br from-highlight/10 to-transparent blur-3xl"
        style={{ bottom: '20%', right: '15%' }}
        animate={{
          scale: [1.2, 1, 1.2],
          opacity: [0.2, 0.4, 0.2],
          x: [0, -40, 0],
          y: [0, -20, 0],
        }}
        transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute w-64 h-64 rounded-full bg-gradient-to-br from-purple/10 to-transparent blur-3xl"
        style={{ top: '50%', left: '60%' }}
        animate={{
          scale: [1, 1.3, 1],
          opacity: [0.15, 0.35, 0.15],
        }}
        transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
};