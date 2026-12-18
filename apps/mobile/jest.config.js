/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.spec.ts", "**/*.spec.tsx"],
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json"],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          jsx: "react-jsx",
          module: "CommonJS",
          moduleResolution: "Node",
          esModuleInterop: true,
          strict: true,
          skipLibCheck: true
        }
      }
    ]
  },
  moduleNameMapper: {
    "^react-native$": "<rootDir>/tests/__mocks__/react-native.tsx",
    "^expo-device$": "<rootDir>/tests/__mocks__/expo-device.ts",
    "^expo-notifications$": "<rootDir>/tests/__mocks__/expo-notifications.ts",
    "^expo-secure-store$": "<rootDir>/tests/__mocks__/expo-secure-store.ts",
    "^expo-status-bar$": "<rootDir>/tests/__mocks__/expo-status-bar.tsx"
  }
};
