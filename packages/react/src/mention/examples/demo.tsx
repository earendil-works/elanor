import {Mention, Text} from '@earendil-works/elanor-react';

export default function MentionDemo() {
  return (
    <Text>
      <Mention>@pi</Mention> can you check the build before <Mention>@ann</Mention> ships it?
    </Text>
  );
}
