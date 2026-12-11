"use client";

import * as React from "react";
import { MotionConfig, motion, type Variants } from "motion/react";

/**
 * Scroll-in animations. Content fades up once as it enters the viewport. With "reduce motion"
 * turned on in the device settings, motion keeps only the fade (no movement).
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const TAGS = { div: motion.div, section: motion.section, ul: motion.ul, ol: motion.ol, li: motion.li } as const;
type Tag = keyof typeof TAGS;
const VIEWPORT = { once: true, margin: "0px 0px -60px 0px" } as const;

export function Reveal({ children, className, delay = 0, y = 28, as = "div" }: { children: React.ReactNode; className?: string; delay?: number; y?: number; as?: Tag }) {
  const Comp = TAGS[as];
  return (
    <MotionConfig reducedMotion="user">
      <Comp className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={VIEWPORT} transition={{ duration: 0.75, delay, ease: EASE }}>
        {children}
      </Comp>
    </MotionConfig>
  );
}

const group: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };
const item: Variants = { hidden: { opacity: 0, y: 26, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.65, ease: EASE } } };

/** A list or grid whose items animate in one after another. Use with <StaggerItem>. */
export function Stagger({ children, className, as = "div" }: { children: React.ReactNode; className?: string; as?: Tag }) {
  const Comp = TAGS[as];
  return (
    <MotionConfig reducedMotion="user">
      <Comp className={className} variants={group} initial="hidden" whileInView="show" viewport={VIEWPORT}>
        {children}
      </Comp>
    </MotionConfig>
  );
}

export function StaggerItem({ children, className, as = "div" }: { children: React.ReactNode; className?: string; as?: Tag }) {
  const Comp = TAGS[as];
  return (
    <Comp className={className} variants={item}>
      {children}
    </Comp>
  );
}

/** A horizontal line that draws itself from left to right when it scrolls into view. */
export function DrawLine({ className }: { className?: string }) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div aria-hidden className={className} style={{ originX: 0 }} initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={VIEWPORT} transition={{ duration: 1.4, ease: EASE, delay: 0.2 }} />
    </MotionConfig>
  );
}
