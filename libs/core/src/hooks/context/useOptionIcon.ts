import { FunctionComponent, useContext } from 'react';
import { EditorContext } from '../../EditorContext';
import { EditorContextProps, IconProps } from '../../types';

/**
 * Looks up the icon components named by `InputOption.icon`. Returns a resolver: given a name it
 * gives the component registered under it, or undefined when the registry has no such icon (or no
 * icons at all), in which case the option is drawn without one.
 */
export const useOptionIcon = (): ((name: string | undefined) => FunctionComponent<IconProps> | undefined) => {
  const { componentRegistry } = useContext<EditorContextProps>(EditorContext);
  const icons = componentRegistry?.icons;
  return (name) => (name && icons ? icons[name] : undefined);
};
