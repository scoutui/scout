import React__default, { Component } from 'react';
import PropTypes from 'prop-types';

class Toggle extends Component {
  render() {
    return /*#__PURE__*/React__default.createElement("button", { "aria-pressed": this.props.isOn }, this.props.label);
  }
}
Toggle.propTypes = process.env.NODE_ENV === "production" ? {} : {
  label: PropTypes.string.isRequired,
  isOn: PropTypes.bool
};
Toggle.defaultProps = {
  isOn: false
};

export { Toggle };
