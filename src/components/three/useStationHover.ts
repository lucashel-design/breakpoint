"use client";

import { createContext, useContext } from "react";
import type * as THREE from "three";
import type { ModuleId } from "@/components/station/modules";

export type StationState = {
  /** Module under the pointer or keyboard focus (shared by meshes and labels). */
  hovered: ModuleId | null;
  setHovered: (id: ModuleId | null) => void;
  /** 3D points the HTML labels follow (registered by the station meshes). */
  registerAnchor: (id: ModuleId, object: THREE.Object3D | null) => void;
};

/** R3F forwards React context into the canvas, so the provider lives outside <Canvas>. */
export const StationContext = createContext<StationState>({
  hovered: null,
  setHovered: () => {},
  registerAnchor: () => {},
});

export const useStation = () => useContext(StationContext);
