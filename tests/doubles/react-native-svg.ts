import React from 'react';

/** react-native-svg reads React Native's own source, which node cannot parse; a test that looks at a drawing mocks it itself. */
const shape = (name: string) => (props: { children?: React.ReactNode }) => React.createElement(name, props, props.children);
export const Svg = shape('Svg'), Path = shape('Path'), Circle = shape('Circle'), G = shape('G'), Line = shape('Line'), Rect = shape('Rect'), Polyline = shape('Polyline'), Polygon = shape('Polygon'), Ellipse = shape('Ellipse'), Defs = shape('Defs'), ClipPath = shape('ClipPath');
export default Svg;
