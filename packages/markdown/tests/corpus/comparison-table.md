Here's how the three parsers compare:

| Parser      |  Speed | CommonMark | Notes                                                  |
| :---------- | -----: | :--------: | ------------------------------------------------------ |
| marked      |   fast |   mostly   | Small, _extensible_ tokenizer                          |
| markdown-it |   fast |    yes     | Plugins for ~~everything~~ most things                 |
| remark      | slower |    yes     | Full syntax tree, see [unified](https://unifiedjs.com) |

For streaming, **marked** is a good fit because its lexer is cheap to run again.
