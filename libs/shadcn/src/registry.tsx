import React from 'react';
import type {
  BlockComponentProps,
  ComponentRegistry,
  DecoratorRegistry,
  IconRegistry,
  FieldsetProps,
  FormMetadata,
  InputFieldLayoutProps,
  InputFieldRegistry,
  ListInputProps,
  UtilityComponentRegistry
} from '@mito-forms/core';

// Import UI components
import { AddRowButton } from './components/AddRowButton';
import { DeleteRowButton } from './components/DeleteRowButton';
import { LoadingIndicator } from './components/LoadingIndicator';
import { FormDivider } from './components/FormDivider';
import { TabbedSection } from './components/TabbedSection';

// Import input components
import { TextField } from './inputs/TextField';
import { TextArea } from './inputs/TextArea';
import { PasswordField } from './inputs/PasswordField';
import { CheckBox } from './inputs/CheckBox';
import { Selector } from './inputs/Selector';
import { SwitchField } from './inputs/SwitchField';
import { RadioList } from './inputs/RadioList';
import { FileUpload } from './inputs/FileUpload';
import { ProgressBar } from './inputs/ProgressBar';
import { StaticText } from './inputs/StaticText';
import { ButtonSelector } from './inputs/ButtonSelector';
import { CheckList } from './inputs/CheckList';
import { SwitchList } from './inputs/SwitchList';
import { NumberField } from './inputs/NumberField';
import { SliderField } from './inputs/SliderField';

// Import decorators
import { FieldDecorator, HorizontalFieldDecorator } from './decorators/FieldDecorator';
import { FieldsetDecorator, MultiColumnFieldsetDecorator } from './decorators/FieldsetDecorator';
import { TableRowFieldsetDecorator } from './decorators/TableRowFieldsetDecorator';

// Import ListEditor
import { ListEditor } from './components/ListEditor';

// Block component for layout
const Block: React.FunctionComponent<BlockComponentProps> = ({ className, children }) => (
  <div className={className}>{children}</div>
);

// Create the input field registry
const inputFields: InputFieldRegistry = {
  text: TextField,
  textbox: TextArea,
  password: PasswordField,
  checkbox: CheckBox,
  select: Selector,
  switch: SwitchField,
  radio: RadioList,
  fileUpload: FileUpload,
  progress: ProgressBar,
  staticText: StaticText,
  buttonSelector: ButtonSelector,
  checkList: CheckList,
  switchList: SwitchList,
  number: NumberField,
  slider: SliderField
};

// Create the utility components registry
const utilityComponents: UtilityComponentRegistry = {
  addRowButton: AddRowButton,
  deleteRowButton: DeleteRowButton,
  loading: LoadingIndicator,
  block: Block,
  tabbedSection: TabbedSection,
  divider: FormDivider
};

// Create the decorators registry
const decorators: DecoratorRegistry = {
  defaultFieldDecorator: FieldDecorator,
  defaultFieldsetDecorator: FieldsetDecorator,
  defaultFormDecorator: undefined,
  defaultListEditorDecorator: ListEditor,
  customDecorators: {
    compactField: FieldDecorator,
    horizontalField: HorizontalFieldDecorator,
    horizontalJustifiedField: HorizontalFieldDecorator,
    multiColumnFieldset: MultiColumnFieldsetDecorator,
    tableRowFieldset: TableRowFieldsetDecorator,
    columnFieldset: FieldsetDecorator
  }
};

const buildRegistry = (
  inputs: InputFieldRegistry,
  utils: UtilityComponentRegistry,
  decoratorRegistry: DecoratorRegistry,
  icons: IconRegistry
): ComponentRegistry => {
  const custom = decoratorRegistry.customDecorators;
  return {
    icons,
    inputFields: inputs,
    utilityComponents: utils,
    decorators: decoratorRegistry,
    getFieldDecorator: (name: string) =>
      (custom[name] as React.FunctionComponent<InputFieldLayoutProps>) ||
      decoratorRegistry.defaultFieldDecorator,
    getFieldsetDecorator: (name: string) =>
      (custom[name] as React.FunctionComponent<FieldsetProps>) ||
      decoratorRegistry.defaultFieldsetDecorator,
    getFormDecorator: (name: string) =>
      (custom[name] as React.FunctionComponent<FormMetadata>) ||
      decoratorRegistry.defaultFormDecorator,
    getListEditorDecorator: (name: string) =>
      (custom[name] as React.FunctionComponent<ListInputProps>) ||
      decoratorRegistry.defaultListEditorDecorator
  };
};

export type ShadcnRegistryOverrides = {
  /** Icons that options can name through `InputOption.icon`. The adapter ships none of its own. */
  icons?: IconRegistry;
  inputFields?: Partial<InputFieldRegistry>;
  utilityComponents?: Partial<UtilityComponentRegistry>;
  decorators?: Partial<Omit<DecoratorRegistry, 'customDecorators'>> & {
    customDecorators?: DecoratorRegistry['customDecorators'];
  };
};

/**
 * Build a shadcn component registry, optionally replacing individual inputs,
 * utility components or decorators. Each call returns a fresh object, so the
 * result is safe to mutate.
 */
export const createShadcnComponentRegistry = (
  overrides: ShadcnRegistryOverrides = {}
): ComponentRegistry =>
  buildRegistry(
    { ...inputFields, ...overrides.inputFields } as InputFieldRegistry,
    { ...utilityComponents, ...overrides.utilityComponents } as UtilityComponentRegistry,
    {
      ...decorators,
      ...overrides.decorators,
      customDecorators: {
        ...decorators.customDecorators,
        ...overrides.decorators?.customDecorators
      }
    },
    { ...overrides.icons }
  );

/** Shared default registry. Use createShadcnComponentRegistry() to customize. */
export const SHADCN_REGISTRY: ComponentRegistry = createShadcnComponentRegistry();
