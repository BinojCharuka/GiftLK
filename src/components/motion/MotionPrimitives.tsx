"use client";

import React from "react";
import { motion, type HTMLMotionProps } from "framer-motion";

const gentleEase = [0.22, 1, 0.36, 1] as const;

export function FadeIn({
  children,
  className,
  delay = 0,
  y = 8,
  ...props
}: HTMLMotionProps<"div"> & { delay?: number; y?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay, ease: gentleEase }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function PressableCard({
  children,
  className,
  ...props
}: HTMLMotionProps<"div">) {
  return (
    <motion.div
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.99 }}
      transition={{ duration: 0.18, ease: gentleEase }}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function StepTransition({
  children,
  stepKey,
  className,
}: {
  children: React.ReactNode;
  stepKey: string | number;
  className?: string;
}) {
  return (
    <motion.div
      key={stepKey}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.22, ease: gentleEase }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
