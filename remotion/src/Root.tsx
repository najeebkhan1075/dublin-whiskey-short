import React from "react";
import { Composition } from "remotion";
import { DublinWhiskeyShort, DUBLIN_FRAMES } from "./videos/dublin/Bridge";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="DublinWhiskeyShort" component={DublinWhiskeyShort} durationInFrames={DUBLIN_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
