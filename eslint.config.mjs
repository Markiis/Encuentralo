import js from "@eslint/js";
import globals from "globals";

export default [
    { ignores: ["node_modules/**"] },
    {
        files: ["js/**/*.js"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: globals.browser,
        },
        rules: {
            ...js.configs.recommended.rules,
            "no-undef": "error",
            "no-unused-vars": "error",
        },
    },
];
