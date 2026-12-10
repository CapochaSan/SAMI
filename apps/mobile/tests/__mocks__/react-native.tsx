import React, { forwardRef, useImperativeHandle } from "react";

const createHost = (name: string) => {
  const Comp = forwardRef<unknown, Record<string, unknown>>(
    ({ children, ...props }, ref) => {
      useImperativeHandle(ref, () => ({
        focus: jest.fn()
      }));
      return React.createElement(name, props, children as React.ReactNode);
    }
  );
  Comp.displayName = name;
  return Comp;
};

export const View = createHost("View");
export const SafeAreaView = createHost("SafeAreaView");
export const ScrollView = createHost("ScrollView");
export const KeyboardAvoidingView = createHost("KeyboardAvoidingView");
export const Text = createHost("Text");
export const TextInput = createHost("TextInput");
export const Image = createHost("Image");
export const Pressable = createHost("Pressable");
export const TouchableOpacity = createHost("TouchableOpacity");
export const ActivityIndicator = createHost("ActivityIndicator");
export const Switch = createHost("Switch");
export const RefreshControl = createHost("RefreshControl");

export const Modal = ({
  visible = true,
  children,
  ...props
}: {
  visible?: boolean;
  children?: React.ReactNode;
}) => {
  if (!visible) return null;
  return React.createElement("Modal", props, children);
};

export const FlatList = <T,>({
  data,
  renderItem,
  ListEmptyComponent
}: {
  data: T[];
  renderItem: (info: { item: T; index: number }) => React.ReactNode;
  ListEmptyComponent?: React.ReactNode;
}) => {
  if (!data || data.length === 0) {
    return React.createElement("FlatListEmpty", {}, ListEmptyComponent);
  }
  return React.createElement(
    "FlatList",
    {},
    data.map((item, index) =>
      React.createElement(
        React.Fragment,
        { key: String(index) },
        renderItem({ item, index })
      )
    )
  );
};

function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) {
    return style.reduce<Record<string, unknown>>(
      (acc, item) => ({ ...acc, ...flattenStyle(item) }),
      {}
    );
  }
  if (typeof style === "object") {
    return style as Record<string, unknown>;
  }
  return {};
}

export const StyleSheet = {
  create: <T extends Record<string, unknown>>(styles: T): T => styles,
  flatten: flattenStyle
};

export const Platform = {
  OS: "android",
  select: <T,>(obj: Record<string, T>) => obj["android"] ?? obj["default"]
};

export const Linking = {
  openURL: jest.fn().mockResolvedValue(undefined)
};
